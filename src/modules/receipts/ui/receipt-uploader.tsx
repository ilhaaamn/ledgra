"use client"

import { DndContext, closestCenter, type DragEndEvent } from "@dnd-kit/core"
import { arrayMove, SortableContext, useSortable, horizontalListSortingStrategy } from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import { Camera, GripVertical, Loader2, Upload, X } from "lucide-react"
import { useRouter } from "next/navigation"
import { useRef, useState } from "react"
import { toast } from "sonner"

import { registerReceipt } from "@/app/(app)/receipts/actions"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { createClient } from "@/lib/supabase/client"
import type { Household } from "@/lib/supabase/types"

const MAX_PHOTOS = 10

type PhotoEntry = {
  id: string
  file: File
  url: string
}

function SortableThumb({ entry, onRemove }: { entry: PhotoEntry; onRemove: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id: entry.id })
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="group relative flex flex-shrink-0 flex-col items-center gap-1"
    >
      <div className="relative size-16 overflow-hidden rounded-lg border">
        <img
          src={entry.url}
          alt={`Page ${entry.id}`}
          className="size-full object-cover"
        />
        <button
          type="button"
          onClick={onRemove}
          className="absolute top-0.5 right-0.5 flex size-4 items-center justify-center rounded-full bg-black/60 text-white opacity-0 transition-opacity group-hover:opacity-100"
        >
          <X className="size-2.5" />
        </button>
        <div className="absolute bottom-0 left-0.5 flex items-center justify-center rounded bg-black/60 px-1 py-px text-[10px] font-medium text-white">
          <GripVertical className="size-2.5 cursor-grab" {...attributes} {...listeners} />
        </div>
      </div>
    </div>
  )
}

export function ReceiptUploader({
  householdId,
  households,
  userId,
}: {
  householdId: string
  households: Household[]
  userId: string
}) {
  const router = useRouter()
  const [photos, setPhotos] = useState<PhotoEntry[]>([])
  const [busy, setBusy] = useState(false)
  const [selectedHouseholdId, setSelectedHouseholdId] = useState(householdId)
  const cameraRef = useRef<HTMLInputElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  function addFiles(files: FileList | null) {
    if (!files) return
    const incoming = Array.from(files).slice(0, MAX_PHOTOS - photos.length)
    if (incoming.length === 0) {
      if (files.length > 0 && photos.length >= MAX_PHOTOS)
        toast.error(`Maximum ${MAX_PHOTOS} photos per receipt`)
      return
    }
    const entries: PhotoEntry[] = incoming.map((file) => ({
      id: crypto.randomUUID(),
      file,
      url: URL.createObjectURL(file),
    }))
    setPhotos((prev) => [...prev, ...entries])
    if (cameraRef.current) cameraRef.current.value = ""
    if (fileRef.current) fileRef.current.value = ""
  }

  function removePhoto(id: string) {
    setPhotos((prev) => {
      const entry = prev.find((p) => p.id === id)
      if (entry) URL.revokeObjectURL(entry.url)
      return prev.filter((p) => p.id !== id)
    })
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event
    if (!over || active.id === over.id) return
    setPhotos((prev) => {
      const oldIndex = prev.findIndex((p) => p.id === active.id)
      const newIndex = prev.findIndex((p) => p.id === over.id)
      return arrayMove(prev, oldIndex, newIndex)
    })
  }

  async function handleUpload() {
    if (!photos.length || !households.some(h => h.id === selectedHouseholdId)) return
    setBusy(true)
    const supabase = createClient()
    const uploaded: string[] = []

    try {
      for (const photo of photos) {
        const ext = photo.file.name.split(".").pop() ?? "jpg"
        const path = `${userId}/${crypto.randomUUID()}.${ext}`
        const { error } = await supabase.storage
          .from("receipts")
          .upload(path, photo.file, { contentType: photo.file.type, upsert: false })
        if (error) throw error
        uploaded.push(path)
      }
      await registerReceipt(selectedHouseholdId, uploaded)
      toast.success("Receipt uploaded. Extracting details…")
      router.refresh()
      setPhotos([])
      setSelectedHouseholdId(householdId)
    } catch (err) {
      if (uploaded.length > 0) {
        await supabase.storage.from("receipts").remove(uploaded)
      }
      toast.error(err instanceof Error ? err.message : "Upload failed")
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Capture a receipt</CardTitle>
        <CardDescription>
          {photos.length === 0
            ? "Snap a photo or upload images. We extract the merchant, total, tax and line items automatically."
            : `${photos.length} photo${photos.length !== 1 ? "s" : ""} selected. Drag to reorder pages.`}
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        <div className="grid gap-2">
          <label className="text-sm font-medium">Household</label>
          <Select disabled={busy} value={selectedHouseholdId} onValueChange={setSelectedHouseholdId}>
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Select a household" />
            </SelectTrigger>
            <SelectContent>
              {households.map((h) => (
                <SelectItem key={h.id} value={h.id}>
                  {h.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-wrap gap-3">
          <input
            ref={cameraRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => addFiles(e.target.files)}
          />
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => addFiles(e.target.files)}
          />
          <Button
            type="button"
            disabled={busy || photos.length >= MAX_PHOTOS}
            onClick={() => cameraRef.current?.click()}
          >
            <Camera className="size-4" />
            Take photo
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={busy || photos.length >= MAX_PHOTOS}
            onClick={() => fileRef.current?.click()}
          >
            <Upload className="size-4" />
            Upload images
          </Button>
        </div>

        {photos.length > 0 && (
          <DndContext collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
            <SortableContext items={photos.map((p) => p.id)} strategy={horizontalListSortingStrategy}>
              <div className="flex gap-2 overflow-x-auto pb-1">
                {photos.map((entry, i) => (
                  <SortableThumb
                    key={entry.id}
                    entry={entry}
                    onRemove={() => removePhoto(entry.id)}
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>
        )}

        {photos.length > 0 && (
          <Button type="button" disabled={busy || !selectedHouseholdId} onClick={handleUpload}>
            {busy ? <Loader2 className="size-4 animate-spin" /> : null}
            {busy ? "Uploading…" : `Upload receipt (${photos.length} photo${photos.length !== 1 ? "s" : ""})`}
          </Button>
        )}
      </CardContent>
    </Card>
  )
}