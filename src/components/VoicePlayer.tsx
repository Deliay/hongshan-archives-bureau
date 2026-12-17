import { useState, useCallback } from 'react'
import { getAudioUrl } from '../lib/audio'
import { playVoiceUrl, stopActiveVoice } from '../lib/voicePlayback'

interface VoicePlayerProps {
  voId: string
  locale: string
}

export default function VoicePlayer({ voId, locale }: VoicePlayerProps) {
  const [playing, setPlaying] = useState(false)

  const toggle = useCallback(() => {
    if (playing) {
      stopActiveVoice()
      setPlaying(false)
      return
    }
    playVoiceUrl(getAudioUrl(voId, locale), () => setPlaying(false))
    setPlaying(true)
  }, [playing, voId, locale])

  return (
    <button
      type="button"
      onClick={toggle}
      className="w-6 h-6 flex items-center justify-center rounded hover:bg-archive-border transition-colors"
      aria-label={playing ? 'Pause' : 'Play'}
    >
      {playing ? (
        <svg className="w-3 h-3 text-archive-gold" viewBox="0 0 24 24" fill="currentColor">
          <rect x="6" y="4" width="4" height="16" />
          <rect x="14" y="4" width="4" height="16" />
        </svg>
      ) : (
        <svg className="w-3 h-3 text-archive-dust" viewBox="0 0 24 24" fill="currentColor">
          <polygon points="5,3 19,12 5,21" />
        </svg>
      )}
    </button>
  )
}
