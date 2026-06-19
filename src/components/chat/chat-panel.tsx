"use client"

import { useCallback, useEffect, useState } from "react"
import { useChat } from "@ai-sdk/react"
import { DefaultChatTransport } from "ai"
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { ChatMessages } from "./chat-messages"
import { ChatInput } from "./chat-input"
import { ChatTrigger } from "./chat-trigger"

interface ChatPanelProps {
  householdId: string
}

export function ChatPanel({ householdId }: ChatPanelProps) {
  const { messages, sendMessage, status, error } = useChat({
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
        <SheetContent side="right" className="flex w-full flex-col sm:max-w-md">
          <SheetHeader>
            <SheetTitle>Ledgra AI</SheetTitle>
          </SheetHeader>
          <ChatMessages
            messages={messages}
            isLoading={isLoading}
            error={error}
            onSuggestionClick={handleSuggestionClick}
          />
          <ChatInput onSend={handleSend} disabled={isLoading} />
        </SheetContent>
      </Sheet>
    </>
  )
}
