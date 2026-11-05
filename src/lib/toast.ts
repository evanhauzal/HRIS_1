import { useEffect, useState } from 'react'

export interface ToastItem {
  id: number
  title: string
  description?: string
  tone: 'success' | 'error' | 'info'
}

type Listener = (toasts: ToastItem[]) => void

let items: ToastItem[] = []
const listeners = new Set<Listener>()
let counter = 0

function emit() {
  for (const l of listeners) l(items)
}

export function toast(title: string, description?: string, tone: ToastItem['tone'] = 'success') {
  const id = ++counter
  items = [...items, { id, title, description, tone }]
  emit()
  window.setTimeout(() => {
    items = items.filter((t) => t.id !== id)
    emit()
  }, 4000)
}

export function useToasts(): ToastItem[] {
  const [state, setState] = useState<ToastItem[]>(items)
  useEffect(() => {
    listeners.add(setState)
    return () => {
      listeners.delete(setState)
    }
  }, [])
  return state
}
