export interface VoicePlaybackHandle {
  stop: () => void
}

interface ActiveVoice {
  stop: (notify: boolean) => void
}

let activeVoice: ActiveVoice | null = null

export function stopActiveVoice(): void {
  const current = activeVoice
  if (!current) return
  activeVoice = null
  current.stop(true)
}

export function playVoiceUrl(url: string, onStop: () => void): VoicePlaybackHandle {
  stopActiveVoice()
  const audio = new Audio(url)
  let finalized = false

  const handle: ActiveVoice = {
    stop: (notify: boolean) => {
      if (finalized) return
      finalized = true
      if (activeVoice === handle) activeVoice = null
      try {
        audio.pause()
      } catch {
      }
      audio.currentTime = 0
      if (notify) onStop()
    },
  }

  activeVoice = handle
  audio.addEventListener('ended', () => handle.stop(true))
  audio.addEventListener('error', () => handle.stop(true))
  audio.play().catch(() => {
    if (activeVoice === handle) handle.stop(true)
  })

  return {
    stop: () => handle.stop(true),
  }
}
