"use client"

import { canUseWallet } from "@/lib/wallet-access"
import { Fragment, useEffect, useId, useState } from "react"
import { useParams } from "next/navigation"
import { decimalsFor } from "@/lib/money"
import { useChat } from "@ai-sdk/react"
import { DefaultChatTransport } from "ai"
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { ChatMessages } from "./chat-messages"
import { ChatInput } from "./chat-input"
import { ChatTrigger } from "./chat-trigger"
import type { Envelope, Household, Wallet } from "@/lib/supabase/types"

interface ChatPanelProps {
  householdId: string
  households: Household[]
  envelopes: Envelope[]
  wallets: Wallet[]
}

export function ChatPanel(props: ChatPanelProps) {
  const { householdId } = useParams()
  const destination = householdId ?? props.householdId
  if (typeof destination !== "string") return null
  return <ChatSheet key={destination} {...props} householdId={destination} />
}

function ChatSheet(props: ChatPanelProps) {
  const [choice, setChoice] = useState("")
  const active = props.households.find(h => h.id === (props.householdId || choice))
  const [open, setOpen] = useState(false)

  // The sheet unmounts its content on close. Keep the conversation here
  // and let the SDK create a fresh session only when the destination changes.
  const session = useId()
  const { messages, sendMessage, status, error, addToolResult } = useChat({
    id: `${session}:${active?.id ?? ""}`,
    transport: new DefaultChatTransport({ body: { householdId: active?.id } }),
  })
  const isLoading = status === "submitted" || status === "streaming"

  function handleSend(content: string) {
    if (!active?.currency_code || !content.trim() || isLoading) return
    sendMessage({ text: content })
  }

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault()
        setOpen(prev => !prev)
      }
    }
    document.addEventListener("keydown", handleKeyDown)
    return () => document.removeEventListener("keydown", handleKeyDown)
  }, [])

  return (
    <>
      <ChatTrigger onClick={() => setOpen(true)} />
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="right" className="flex h-full w-full flex-col sm:max-w-md !w-full">
          <SheetHeader>
            <SheetTitle>Aledgra AI · {active?.name ?? "Select a household"}</SheetTitle>
          </SheetHeader>
          {!props.householdId && (
            <select aria-label="Chat household" className="mx-4 rounded-lg border p-2"
              value={choice} onChange={event => setChoice(event.target.value)}>
              <option value="">Select a household</option>
              {props.households.map(h => <option key={h.id} value={h.id}>{h.name} ({h.currency_code})</option>)}
            </select>
          )}
          {active?.currency_code && (
            <Fragment key={active.id}>
              <ChatMessages
                messages={messages}
                isLoading={isLoading}
                error={error}
                onSuggestionClick={handleSend}
                householdId={active.id}
                households={[active]}
                envelopes={props.envelopes.filter(e => e.household_id === active.id)}
                wallets={props.wallets.filter(w => canUseWallet(w, active.id, active.currency_code))}
                decimals={decimalsFor(active.currency_code)}
                currencyCode={active.currency_code}
                addToolResult={addToolResult}
              />
              <ChatInput onSend={handleSend} disabled={isLoading} />
            </Fragment>
          )}
        </SheetContent>
      </Sheet>
    </>
  )
}
