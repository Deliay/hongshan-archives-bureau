export interface VoicePlaybackHandle {
  stop: () => void
}

interface ActiveVoice {
  stop: (notify: boolean) => void
}

export interface VoicePlaybackOptions {
  onBuffering?: () => void
  onPlaying?: () => void
  onStop?: () => void
}

let activeVoice: ActiveVoice | null = null

export function stopActiveVoice(): void {
  const current = activeVoice
  if (!current) return
  activeVoice = null
  current.stop(true)
}

export function playVoiceUrl(url: string, options: VoicePlaybackOptions = {}): VoicePlaybackHandle {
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
      if (notify) options.onStop?.()
    },
  }

  const notifyBuffering = () => {
    if (!finalized) options.onBuffering?.()
  }

  const notifyPlaying = () => {
    if (!finalized) options.onPlaying?.()
  }

  activeVoice = handle
  audio.addEventListener('playing', notifyPlaying)
  audio.addEventListener('waiting', notifyBuffering)
  audio.addEventListener('stalled', notifyBuffering)
  audio.addEventListener('ended', () => handle.stop(true))
  audio.addEventListener('error', () => handle.stop(true))

  options.onBuffering?.()
  const result = audio.play()
  if (result && typeof result.then === 'function') {
    result.then(() => {
      if (activeVoice === handle) notifyPlaying()
    }).catch(() => {
      if (activeVoice === handle) handle.stop(true)
    })
  }

  return {
    stop: () => handle.stop(true),
  }
}
