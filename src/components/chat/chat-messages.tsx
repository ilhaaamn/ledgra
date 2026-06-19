"use client"

import { useEffect, useRef } from "react"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Bot, User } from "lucide-react"
import { cn } from "@/lib/utils"
import type { UIMessage } from "ai"

interface ChatMessagesProps {
  messages: UIMessage[]
  isLoading?: boolean
  error?: Error
  onSuggestionClick?: (suggestion: string) => void
}

export function ChatMessages({
  messages,
  isLoading,
  error,
  onSuggestionClick,
}: ChatMessagesProps) {
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [messages])

  return (
    <div ref={scrollRef} className="flex-1 overflow-y-auto p-4">
      {messages.length === 0 && (
        <div className="flex h-full flex-col items-center justify-center gap-3 text-center text-muted-foreground">
          <Bot className="size-10" />
          <div>
            <p className="font-medium text-foreground">Ledgra AI</p>
            <p className="text-sm">
              Ask me about your finances or create transactions
            </p>
          </div>
          <div className="mt-4 grid gap-2 text-sm">
            <SuggestionPrompt
              text="How much did I spend this month?"
              onClick={() =>
                onSuggestionClick?.("How much did I spend this month?")
              }
            />
            <SuggestionPrompt
              text="Add a coffee for 2.500"
              onClick={() => onSuggestionClick?.("Add a coffee for 2.500")}
            />
            <SuggestionPrompt
              text="Show my budget status"
              onClick={() => onSuggestionClick?.("Show my budget status")}
            />
          </div>
        </div>
      )}
      {messages.map((message) => (
        <MessageBubble key={message.id} message={message} />
      ))}
      {error && (
        <div className="flex gap-3 py-3">
          <Avatar className="size-8">
            <AvatarFallback>
              <Bot className="size-4" />
            </AvatarFallback>
          </Avatar>
          <div className="rounded-2xl bg-destructive/10 px-4 py-2 text-destructive">
            <p className="text-sm">Something went wrong. Please try again.</p>
          </div>
        </div>
      )}
      {isLoading && !error && (
        <div className="flex gap-3 py-3">
          <Avatar className="size-8">
            <AvatarFallback>
              <Bot className="size-4" />
            </AvatarFallback>
          </Avatar>
          <div className="rounded-2xl bg-muted px-4 py-2">
            <span className="animate-pulse">Thinking...</span>
          </div>
        </div>
      )}
    </div>
  )
}

function MessageBubble({ message }: { message: UIMessage }) {
  const isUser = message.role === "user"

  const textContent = message.parts
    ?.filter((part) => part.type === "text")
    .map((part) => (part.type === "text" ? part.text : ""))
    .join("") || ""

  return (
    <div
      className={cn(
        "flex gap-3 py-3",
        isUser ? "flex-row-reverse" : "flex-row",
      )}
    >
      <Avatar className="size-8">
        <AvatarFallback>
          {isUser ? <User className="size-4" /> : <Bot className="size-4" />}
        </AvatarFallback>
      </Avatar>
      <div
        className={cn(
          "max-w-[80%] rounded-2xl px-4 py-2",
          isUser
            ? "bg-gradient-brand text-brand-foreground"
            : "bg-muted text-foreground",
        )}
      >
        <p className="whitespace-pre-wrap text-sm">{textContent}</p>
      </div>
    </div>
  )
}

function SuggestionPrompt({
  text,
  onClick,
}: {
  text: string
  onClick?: () => void
}) {
  return (
    <button
      onClick={onClick}
      className="rounded-lg border border-dashed px-3 py-1.5 text-xs hover:bg-muted cursor-pointer transition-colors"
    >
      {text}
    </button>
  )
}
