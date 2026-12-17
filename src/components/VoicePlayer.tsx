import { useState, useCallback } from 'react'
import { getAudioUrl } from '../lib/audio'
import { playVoiceUrl, stopActiveVoice } from '../lib/voicePlayback'
import { useI18n } from '../i18n'
import BufferingIndicator from './ui/BufferingIndicator'

interface VoicePlayerProps {
  voId: string
  locale: string
}

export default function VoicePlayer({ voId, locale }: VoicePlayerProps) {
  const { t } = useI18n()
  const [playing, setPlaying] = useState(false)
  const [buffering, setBuffering] = useState(false)

  const toggle = useCallback(() => {
    if (playing) {
      stopActiveVoice()
      setPlaying(false)
      setBuffering(false)
      return
    }
    setPlaying(true)
    setBuffering(true)
    playVoiceUrl(getAudioUrl(voId, locale), {
      onBuffering: () => setBuffering(true),
      onPlaying: () => setBuffering(false),
      onStop: () => {
        setPlaying(false)
        setBuffering(false)
      },
    })
  }, [playing, voId, locale])

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={playing ? 'Pause' : 'Play'}
      aria-busy={buffering}
      title={buffering ? t('musicPlayer.buffering') : undefined}
      className="w-6 h-6 flex items-center justify-center rounded hover:bg-archive-border transition-colors"
    >
      {buffering ? (
        <BufferingIndicator className="w-3 h-3 text-archive-gold" />
      ) : playing ? (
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

