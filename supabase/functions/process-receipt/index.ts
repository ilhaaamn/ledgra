import { toMinor } from "./amount.ts"
import { Temporal } from "npm:@js-temporal/polyfill@0.5.1"
import "jsr:@supabase/functions-js/edge-runtime.d.ts"
import { createClient } from "jsr:@supabase/supabase-js@2"

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
}

type StorageRecord = {
  name: string
  bucket_id: string
  owner: string | null
}

type WebhookPayload = {
  type: "INSERT" | "UPDATE" | "DELETE"
  record: StorageRecord
}

type DirectPayload = { receipt_id: string }

type LineItem = {
  description: string
  quantity?: number
  amount_minor: number
  envelope_id: string | null
}

const SUMOPOD_BASE_URL =
  Deno.env.get("SUMOPOD_BASE_URL") ?? "https://ai.sumopod.com/v1"
const SUMOPOD_MODEL = Deno.env.get("SUMOPOD_VISION_MODEL") ?? "gpt-4.1-mini"

const EXTRACTION_PROMPT = `You are a receipt parser. Extract structured data from the receipt image(s).
If multiple images are provided, they are consecutive pages/photos of the same receipt — combine them into a single result.
Return ONLY a JSON object with this exact shape:
{
  "merchant": string|null,
  "purchased_at": string|null (ISO 8601 if a date/time is visible, else null),
  "currency": ISO 4217 code or null,
  "total": number|null (grand total as a decimal number),
  "tax": number|null (tax amount as a decimal number, else null),
  "line_items": [{ "description": string, "quantity": number|null, "amount": number }]
}
Use decimal numbers (e.g. 12.500). Do not invent values that are not visible. Combine line items from all pages, preserving order.`

function admin() {
  return createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  )
}

async function resolveReceiptId(
  supabase: ReturnType<typeof admin>,
  payload: WebhookPayload | DirectPayload,
): Promise<string | null> {
  if ("receipt_id" in payload) return payload.receipt_id
  if (payload.record?.bucket_id !== "receipts") return null
  const { data } = await supabase
    .from("receipts")
    .select("id")
    .contains("storage_paths", [payload.record.name])
    .maybeSingle()
  return data?.id ?? null
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders })
  }

  const supabase = admin()
  let receiptId: string | null = null

  try {
    const payload = (await req.json()) as WebhookPayload | DirectPayload
    receiptId = await resolveReceiptId(supabase, payload)
    console.log("process-receipt invoked", { receiptId, payloadType: "receipt_id" in payload ? "direct" : "webhook" })
    if (!receiptId) {
      return new Response(JSON.stringify({ skipped: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      })
    }

    const { data: receipt, error: fetchErr } = await supabase
      .from("receipts")
      .select("id, user_id, household_id, currency_code, storage_paths")
      .eq("id", receiptId)
      .single()

    console.log("process-receipt lookup", { receiptId, receiptFound: !!receipt, fetchErr: fetchErr?.message })
    if (fetchErr || !receipt) {
      throw new Error(fetchErr?.message ?? `Receipt ${receiptId} not found`)
    }

    await supabase
      .from("receipts")
      .update({ status: "processing" })
      .eq("id", receiptId)

    const { data: ledger } = await supabase.from("households")
      .select("currency_code, reporting_timezone").eq("id", receipt.household_id).single()
    if (!ledger?.currency_code || receipt.currency_code !== ledger.currency_code)
      throw new Error("Unverified receipt currency")
    const decimals = ["BHD", "KWD", "OMR"].includes(ledger.currency_code) ? 3 : 2

    const storagePaths: string[] = receipt.storage_paths ?? []
    console.log("process-receipt paths", { receiptId, pathCount: storagePaths.length })
    if (storagePaths.length === 0) {
      throw new Error("No receipt images attached")
    }
    const signedUrls: string[] = []
    for (const path of storagePaths) {
      const { data: signed } = await supabase.storage
        .from("receipts")
        .createSignedUrl(path, 120)
      if (!signed?.signedUrl) throw new Error("Could not sign receipt URL")
      signedUrls.push(signed.signedUrl)
    }

    const imageContent = signedUrls.map((url) => ({
      type: "image_url" as const,
      image_url: { url },
    }))

    const aiRes = await fetch(`${SUMOPOD_BASE_URL}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${Deno.env.get("SUMOPOD_API_KEY")}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: SUMOPOD_MODEL,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: EXTRACTION_PROMPT },
          {
            role: "user",
            content: [
              { type: "text", text: storagePaths.length > 1 ? "Extract this multi-page receipt." : "Extract this receipt." },
              ...imageContent,
            ],
          },
        ],
      }),
    })

    if (!aiRes.ok) {
      throw new Error(`SumoPod error ${aiRes.status}: ${await aiRes.text()}`)
    }

    const completion = await aiRes.json()
    const content = completion.choices?.[0]?.message?.content ?? "{}"
    const parsed = JSON.parse(content)
    if (parsed.currency && parsed.currency.trim().toUpperCase() !== ledger.currency_code)
      throw new Error("Receipt currency differs from household")
    const purchased = parsed.purchased_at
    const purchasedAt = !purchased ? null : /(?:Z|[+-]\d{2}:\d{2})$/.test(purchased)
      ? Temporal.Instant.from(purchased).toString()
      : Temporal.PlainDateTime.from(purchased).toZonedDateTime(ledger.reporting_timezone).toInstant().toString()

    const lineItems: LineItem[] = Array.isArray(parsed.line_items)
      ? parsed.line_items.map((li: Record<string, unknown>) => ({
          description: String(li.description ?? ""),
          quantity:
            typeof li.quantity === "number" ? li.quantity : undefined,
          amount_minor: toMinor(li.amount, decimals) ?? 0,
          envelope_id: null,
        }))
      : []

    const { data: envelopes } = await supabase
      .from("envelopes")
      .select("id, name")
      .eq("household_id", receipt.household_id)
      .is("archived_at", null)

    const categorized = await categorizeItems(
      parsed.merchant ?? "",
      lineItems,
      envelopes ?? [],
    )

    const suggestedEnvelopeId =
      mostCommonEnvelope(categorized) ??
      (await suggestEnvelope(
        parsed.merchant ?? "",
        lineItems.map((l) => l.description).join(", "),
        envelopes ?? [],
      ))

    const { error: saveError } = await supabase
      .from("receipts")
      .update({
        status: "done",
        merchant: parsed.merchant ?? null,
        total_minor: toMinor(parsed.total ?? null, decimals),
        tax_minor: toMinor(parsed.tax ?? null, decimals),
        purchased_at: purchasedAt,
        line_items: categorized,
        suggested_envelope_id: suggestedEnvelopeId,
        raw_ai: parsed,
        error: null,
      })
      .eq("id", receiptId)

    if (saveError) throw new Error(saveError.message)
    return new Response(JSON.stringify({ ok: true, receipt_id: receiptId }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    })
  } catch (err) {
    if (receiptId) {
      await supabase
        .from("receipts")
        .update({ status: "error", error: String(err) })
        .eq("id", receiptId)
    }
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    })
  }
})

async function categorizeItems(
  merchant: string,
  items: LineItem[],
  envelopes: { id: string; name: string }[],
): Promise<LineItem[]> {
  if (items.length === 0 || envelopes.length === 0) return items
  try {
    const res = await fetch(`${SUMOPOD_BASE_URL}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${Deno.env.get("SUMOPOD_API_KEY")}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: SUMOPOD_MODEL,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              'Assign the best matching budget category id to each receipt line item. Return JSON {"items": [{"index": number, "envelope_id": string|null}]}. Use only ids from the provided list, or null if none fit. Include every item by its index.',
          },
          {
            role: "user",
            content: `Merchant: ${merchant}\nItems: ${JSON.stringify(
              items.map((it, index) => ({ index, description: it.description })),
            )}\nCategories: ${JSON.stringify(envelopes)}`,
          },
        ],
      }),
    })
    if (!res.ok) return items
    const data = await res.json()
    const parsed = JSON.parse(data.choices?.[0]?.message?.content ?? "{}")
    const assignments = Array.isArray(parsed.items) ? parsed.items : []
    const validIds = new Set(envelopes.map((e) => e.id))
    const byIndex = new Map<number, string | null>()
    for (const a of assignments) {
      const idx = Number(a?.index)
      const id = a?.envelope_id
      if (Number.isInteger(idx)) {
        byIndex.set(idx, validIds.has(id) ? id : null)
      }
    }
    return items.map((it, index) => ({
      ...it,
      envelope_id: byIndex.has(index) ? byIndex.get(index)! : null,
    }))
  } catch {
    return items
  }
}

function mostCommonEnvelope(items: LineItem[]): string | null {
  const counts = new Map<string, number>()
  for (const it of items) {
    if (it.envelope_id) {
      counts.set(it.envelope_id, (counts.get(it.envelope_id) ?? 0) + 1)
    }
  }
  let best: string | null = null
  let max = 0
  for (const [id, n] of counts) {
    if (n > max) {
      max = n
      best = id
    }
  }
  return best
}

async function suggestEnvelope(
  merchant: string,
  items: string,
  envelopes: { id: string; name: string }[],
): Promise<string | null> {
  if (envelopes.length === 0) return null
  try {
    const res = await fetch(`${SUMOPOD_BASE_URL}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${Deno.env.get("SUMOPOD_API_KEY")}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: SUMOPOD_MODEL,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              'Pick the single best matching budget category id for a purchase. Return JSON {"id": string|null}. Only use an id from the provided list.',
          },
          {
            role: "user",
            content: `Merchant: ${merchant}\nItems: ${items}\nCategories: ${JSON.stringify(
              envelopes,
            )}`,
          },
        ],
      }),
    })
    if (!res.ok) return null
    const data = await res.json()
    const parsed = JSON.parse(data.choices?.[0]?.message?.content ?? "{}")
    const id = parsed.id
    return envelopes.some((e) => e.id === id) ? id : null
  } catch {
    return null
  }
}
