"use client"

import { useEffect, useRef } from "react"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Bot, Check, User } from "lucide-react"
import { cn } from "@/lib/utils"
import type { UIMessage } from "ai"
import { TransactionConfirmationCard } from "./transaction-confirmation-card"
import type { Envelope, Household, Wallet } from "@/lib/supabase/types"

interface ChatMessagesProps {
  messages: UIMessage[]
  isLoading?: boolean
  error?: Error
  onSuggestionClick?: (suggestion: string) => void
  householdId: string
  households: Household[]
  envelopes: Envelope[]
  wallets: Wallet[]
  decimals: number
  currencyCode: string
  addToolResult: (args: {
    tool: string
    toolCallId: string
    output: unknown
    state?: "output-available"
  }) => void
}

export function ChatMessages({
  messages,
  isLoading,
  error,
  onSuggestionClick,
  householdId,
  households,
  envelopes,
  wallets,
  decimals,
  currencyCode,
  addToolResult,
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
            <p className="font-medium text-foreground">Aledgra AI</p>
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
        <MessageBubble
          key={message.id}
          message={message}
          householdId={householdId}
          households={households}
          envelopes={envelopes}
          wallets={wallets}
          decimals={decimals}
          currencyCode={currencyCode}
          addToolResult={addToolResult}
        />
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

function MessageBubble({
  message,
  householdId,
  households,
  envelopes,
  wallets,
  decimals,
  currencyCode,
  addToolResult,
}: {
  message: UIMessage
  householdId: string
  households: Household[]
  envelopes: Envelope[]
  wallets: Wallet[]
  decimals: number
  currencyCode: string
  addToolResult: (args: {
    tool: string
    toolCallId: string
    output: unknown
    state?: "output-available"
  }) => void
}) {
  const isUser = message.role === "user"

  const toolParts =
    message.parts?.filter(
      (part) =>
        part.type.startsWith("tool-") &&
        part.type === "tool-createTransaction",
    ) ?? []

  const hasPendingConfirmation = toolParts.some(
    (part) =>
      "state" in part && part.state === "input-available",
  )

  const textContent =
    message.parts
      ?.filter((part) => part.type === "text")
      .map((part) => (part.type === "text" ? part.text : ""))
      .join("") || ""

  if (hasPendingConfirmation && !isUser) {
    const toolPart = toolParts.find(
      (part) => "state" in part && part.state === "input-available",
    )
    if (toolPart && "input" in toolPart) {
      const input = toolPart.input as {
        type: "income" | "expense"
        amount: number
        merchant?: string
        note?: string
        envelopeId?: string
        walletId?: string
        occurredAt?: string
      }
      return (
        <div className="flex gap-3 py-3">
          <Avatar className="size-8">
            <AvatarFallback>
              <Bot className="size-4" />
            </AvatarFallback>
          </Avatar>
          <TransactionConfirmationCard
            data={input}
            toolCallId={
              "toolCallId" in toolPart
                ? (toolPart.toolCallId as string)
                : ""
            }
            householdId={householdId}
            households={households}
            envelopes={envelopes}
            wallets={wallets}
            decimals={decimals}
            currencyCode={currencyCode}
            addToolResult={addToolResult}
          />
        </div>
      )
    }
  }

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
        {textContent && (
          <p className="whitespace-pre-wrap text-sm">{textContent}</p>
        )}
        {toolParts.map((part) => {
          if (!("state" in part)) return null
          if (part.state === "output-available") {
            return (
              <div
                key={"toolCallId" in part ? part.toolCallId : undefined}
                className="flex items-center gap-1.5 text-sm text-green-600 dark:text-green-400"
              >
                <Check className="size-3.5" />
                <span>Transaction saved</span>
              </div>
            )
          }
          return null
        })}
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
