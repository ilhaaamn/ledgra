"use client"

import { canUseWallet } from "@/lib/wallet-access"
import { useCallback, useEffect, useState } from "react"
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
  decimals: number
  currencyCode: string
}

export function ChatPanel(props: ChatPanelProps) {
  const { householdId } = useParams()
  const active = props.households.find(h => h.id === householdId) ?? props.households[0]
  if (!active?.currency_code) return null
  return <HouseholdChat key={active.id} {...props} householdId={active.id}
    households={[active]} envelopes={props.envelopes.filter(e => e.household_id === active.id)}
    wallets={props.wallets.filter(w => canUseWallet(w, active.id, active.currency_code))}
    decimals={decimalsFor(active.currency_code)} currencyCode={active.currency_code} />
}

function HouseholdChat({ householdId, households, envelopes, wallets, decimals, currencyCode }: ChatPanelProps) {
  const { messages, sendMessage, status, error, addToolResult } = useChat({
    transport: new DefaultChatTransport({
      body: { householdId },
    }),
  })

  const isLoading = status === "submitted" || status === "streaming"

  const [open, setOpen] = useState(false)

  const toggleChat = useCallback(() => {
    setOpen((prev) => !prev)
  }, [])

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault()
        toggleChat()
      }
    }
    document.addEventListener("keydown", handleKeyDown)
    return () => document.removeEventListener("keydown", handleKeyDown)
  }, [toggleChat])

  function handleSend(content: string) {
    if (!content.trim() || isLoading) return
    sendMessage({ text: content })
  }

  function handleSuggestionClick(suggestion: string) {
    handleSend(suggestion)
  }

  return (
    <>
      <ChatTrigger onClick={toggleChat} />
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="right" className="flex h-full w-full flex-col sm:max-w-md !w-full">
          <SheetHeader>
            <SheetTitle>Aledgra AI · {households[0].name} ({currencyCode})</SheetTitle>
          </SheetHeader>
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
        </SheetContent>
      </Sheet>
    </>
  )
}
