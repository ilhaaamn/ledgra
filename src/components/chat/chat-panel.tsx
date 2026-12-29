"use client"

import { canUseWallet } from "@/lib/wallet-access"
import { useEffect, useState } from "react"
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
            <HouseholdChat key={active.id} householdId={active.id} households={[active]}
              envelopes={props.envelopes.filter(e => e.household_id === active.id)}
              wallets={props.wallets.filter(w => canUseWallet(w, active.id, active.currency_code))}
              decimals={decimalsFor(active.currency_code)} currencyCode={active.currency_code} />
          )}
        </SheetContent>
      </Sheet>
    </>
  )
}

function HouseholdChat({ householdId, households, envelopes, wallets, decimals, currencyCode }: ChatPanelProps & { decimals: number; currencyCode: string }) {
  const { messages, sendMessage, status, error, addToolResult } = useChat({
    transport: new DefaultChatTransport({
      body: { householdId },
    }),
  })

  const isLoading = status === "submitted" || status === "streaming"

  function handleSend(content: string) {
    if (!content.trim() || isLoading) return
    sendMessage({ text: content })
  }

  function handleSuggestionClick(suggestion: string) {
    handleSend(suggestion)
  }

  return (
    <>
      <ChatMessages
        messages={messages}
        isLoading={isLoading}
        error={error}
        onSuggestionClick={handleSuggestionClick}
        householdId={householdId}
        households={households}
        envelopes={envelopes}
        wallets={wallets}
        decimals={decimals}
        currencyCode={currencyCode}
        addToolResult={addToolResult}
      />
      <ChatInput onSend={handleSend} disabled={isLoading} />
    </>
  )
}
