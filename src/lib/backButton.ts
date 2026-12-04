import { App as CapacitorApp } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'

type BackHandler = () => boolean

const handlers: BackHandler[] = []
let started = false
let removeNative: (() => void) | null = null
let removeCustom: (() => void) | null = null

function handleBack(): void {
  for (let index = handlers.length - 1; index >= 0; index -= 1) {
    if (handlers[index]() !== false) return
  }
  if (Capacitor.isNativePlatform()) {
    void CapacitorApp.exitApp()
  }
}

export function startBackButton(): () => void {
  if (started) return () => {}
  started = true

  const onCustom = () => handleBack()
  window.addEventListener('metano-back', onCustom)
  removeCustom = () => window.removeEventListener('metano-back', onCustom)

  if (Capacitor.isNativePlatform()) {
    void CapacitorApp.addListener('backButton', () => handleBack()).then((handle) => {
      removeNative = () => {
        void handle.remove()
      }
    })
  }

  return () => {
    removeNative?.()
    removeNative = null
    removeCustom?.()
    removeCustom = null
    handlers.length = 0
    started = false
  }
}

export function pushBackHandler(handler: BackHandler): () => void {
  handlers.push(handler)
  return () => {
    const index = handlers.lastIndexOf(handler)
    if (index >= 0) handlers.splice(index, 1)
  }
}
