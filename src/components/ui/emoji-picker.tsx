"use client"

import { useState, useMemo, useCallback } from "react"
import rawData from "@emoji-mart/data"
import type { EmojiMartData } from "@emoji-mart/data"

const data = rawData as unknown as EmojiMartData
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

const CATEGORY_NAMES: Record<string, string> = {
  people: "Smileys & People",
  nature: "Animals & Nature",
  foods: "Food & Drink",
  activity: "Activities",
  places: "Travel & Places",
  objects: "Objects",
  symbols: "Symbols",
  flags: "Flags",
}

const CATEGORY_SORT = [
  "people",
  "nature",
  "foods",
  "activity",
  "places",
  "objects",
  "symbols",
  "flags",
]

type EmojiItem = { id: string; native: string; name: string; keywords: string[] }

function buildEmojiIndex() {
  const emojis = new Map<string, EmojiItem>()
  const categories: { id: string; emojis: EmojiItem[] }[] = []

  for (const [id, raw] of Object.entries(data.emojis) as [string, any][]) {
    emojis.set(id, {
      id,
      native: raw.skins[0].native,
      name: raw.name,
      keywords: raw.keywords ?? [],
    })
  }

  for (const cat of data.categories) {
    const items = cat.emojis
      .map((id: string) => emojis.get(id))
      .filter(Boolean) as EmojiItem[]
    if (items.length > 0) {
      categories.push({ id: cat.id, emojis: items })
    }
  }

  categories.sort(
    (a, b) => CATEGORY_SORT.indexOf(a.id) - CATEGORY_SORT.indexOf(b.id),
  )

  return { categories }
}

const index = buildEmojiIndex()

export function EmojiPicker({
  onEmojiSelect,
}: {
  onEmojiSelect: (emoji: string) => void
}) {
  const [query, setQuery] = useState("")

  const filtered = useMemo(() => {
    if (!query.trim()) return null
    const q = query.toLowerCase()
    const results: EmojiItem[] = []
    for (const cat of index.categories) {
      for (const emoji of cat.emojis) {
        if (
          emoji.native === q ||
          emoji.id.includes(q) ||
          emoji.name.toLowerCase().includes(q) ||
          emoji.keywords.some((k) => k.toLowerCase().includes(q))
        ) {
          results.push(emoji)
        }
      }
    }
    return results
  }, [query])

  const handleClick = useCallback(
    (native: string) => {
      onEmojiSelect(native)
      setQuery("")
    },
    [onEmojiSelect],
  )

  return (
    <div className="flex flex-col">
      <div className="sticky top-0 z-10 border-b bg-popover p-2">
        <Input
          placeholder="Search emoji…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="h-8 text-sm"
        />
      </div>
      <div className="overflow-y-auto overscroll-contain" style={{ height: 360 }}>
        {filtered ? (
          <div className="grid grid-cols-8 gap-0.5 p-2 sm:grid-cols-9">
            {filtered.map((emoji) => (
              <button
                key={emoji.id}
                type="button"
                className="flex size-8 cursor-pointer items-center justify-center rounded-md text-lg hover:bg-accent"
                title={emoji.name}
                onClick={() => handleClick(emoji.native)}
              >
                {emoji.native}
              </button>
            ))}
            {filtered.length === 0 && (
              <p className="col-span-full py-8 text-center text-sm text-muted-foreground">
                No emojis found
              </p>
            )}
          </div>
        ) : (
          <div>
            {index.categories.map((cat) => (
              <div key={cat.id}>
                <div className="sticky top-0 bg-popover px-2 py-1.5 text-xs font-medium text-muted-foreground">
                  {CATEGORY_NAMES[cat.id] ?? cat.id}
                </div>
                <div className="grid grid-cols-8 gap-0.5 px-2 pb-2 sm:grid-cols-9">
                  {cat.emojis.map((emoji) => (
                    <button
                      key={emoji.id}
                      type="button"
                      className="flex size-8 cursor-pointer items-center justify-center rounded-md text-lg hover:bg-accent"
                      title={emoji.name}
                      onClick={() => handleClick(emoji.native)}
                    >
                      {emoji.native}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
