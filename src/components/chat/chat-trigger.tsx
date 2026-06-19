"use client"

import { MessageCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

interface ChatTriggerProps {
  onClick: () => void
  className?: string
}

export function ChatTrigger({ onClick, className }: ChatTriggerProps) {
  return (
    <Button
      onClick={onClick}
      size="icon-lg"
      className={cn(
        "fixed left-4 bottom-24 z-50 rounded-full shadow-lg md:left-auto md:right-6 md:bottom-6",
        "bg-gradient-to-br from-brand to-brand-accent hover:opacity-90",
        className,
      )}
    >
      <MessageCircle className="size-5" />
      <span className="sr-only">Open AI Chat</span>
    </Button>
  )
}
