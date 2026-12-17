import { useEffect, useRef, useState } from 'react'
import { getAudioUrl } from '../../lib/audio'
import { playVoiceUrl, type VoicePlaybackHandle } from '../../lib/voicePlayback'
import { useI18n } from '../../i18n'
import BufferingIndicator from '../ui/BufferingIndicator'
import type { MultiplayerEmoji } from '../../lib/types'

interface MultiplayerEmojiSectionProps {
  emojis: MultiplayerEmoji[]
  locale: string
}

export default function MultiplayerEmojiSection({ emojis, locale }: MultiplayerEmojiSectionProps) {
  const [playingId, setPlayingId] = useState<string | null>(null)
  const [bufferingId, setBufferingId] = useState<string | null>(null)
  const playbackRef = useRef<VoicePlaybackHandle | null>(null)

  useEffect(() => () => {
    playbackRef.current?.stop()
    playbackRef.current = null
  }, [])

  const playEmoji = (emoji: MultiplayerEmoji) => {
    if (emoji.voIds.length === 0) return
    const index = emoji.voIds.length === 1 ? 0 : Math.floor(Math.random() * emoji.voIds.length)
    const voId = emoji.voIds[index]
    const handle = playVoiceUrl(getAudioUrl(voId, locale), {
      onBuffering: () => {
        setPlayingId(emoji.id)
        setBufferingId(emoji.id)
      },
      onPlaying: () => {
        setPlayingId(emoji.id)
        setBufferingId(current => (current === emoji.id ? null : current))
      },
      onStop: () => {
        setPlayingId(current => (current === emoji.id ? null : current))
        setBufferingId(current => (current === emoji.id ? null : current))
      },
    })
    playbackRef.current = handle
  }

  return (
    <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
      {emojis.map((emoji) => (
        <EmojiTile
          key={emoji.id}
          emoji={emoji}
          playing={playingId === emoji.id}
          buffering={bufferingId === emoji.id}
          onPlay={() => playEmoji(emoji)}
        />
      ))}
    </div>
  )
}

function EmojiTile({ emoji, playing, buffering, onPlay }: { emoji: MultiplayerEmoji; playing: boolean; buffering: boolean; onPlay: () => void }) {
  const { t } = useI18n()
  const [iconFailed, setIconFailed] = useState(false)
  const disabled = emoji.voIds.length === 0
  const bufferingLabel = t('musicPlayer.buffering')

  return (
    <button
      type="button"
      onClick={onPlay}
      disabled={disabled}
      aria-label={emoji.name}
      aria-pressed={playing}
      aria-busy={buffering}
      title={buffering ? bufferingLabel : emoji.name}
      className={`flex flex-col items-center gap-1.5 p-2 rounded border transition-colors ${
        playing
          ? 'border-archive-gold bg-archive-gold/10'
          : 'border-archive-border bg-archive-file hover:border-archive-gold/40'
      } ${disabled ? 'opacity-50 cursor-default' : 'cursor-pointer'}`}
    >
      <div className="relative w-10 h-10 flex items-center justify-center">
        {emoji.iconUrl && !iconFailed ? (
          <img
            src={emoji.iconUrl}
            alt=""
            className="w-10 h-10 object-contain"
            loading="lazy"
            onError={() => setIconFailed(true)}
          />
        ) : (
          <span className="text-sm text-archive-lead">?</span>
        )}
        {buffering && (
          <span className="absolute inset-0 flex items-center justify-center rounded bg-archive-ink/60">
            <BufferingIndicator className="text-archive-gold" />
          </span>
        )}
      </div>
      <span className={`text-[10px] truncate max-w-full ${buffering ? 'text-archive-gold' : 'text-archive-dust'}`}>
        {buffering ? bufferingLabel : emoji.name}
      </span>
    </button>
  )
}

