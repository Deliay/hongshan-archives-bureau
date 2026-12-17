import { useEffect, useRef, useState } from 'react'
import { getAudioUrl } from '../../lib/audio'
import { playVoiceUrl, type VoicePlaybackHandle } from '../../lib/voicePlayback'
import type { MultiplayerEmoji } from '../../lib/types'

interface MultiplayerEmojiSectionProps {
  emojis: MultiplayerEmoji[]
  locale: string
}

export default function MultiplayerEmojiSection({ emojis, locale }: MultiplayerEmojiSectionProps) {
  const [playingId, setPlayingId] = useState<string | null>(null)
  const playbackRef = useRef<VoicePlaybackHandle | null>(null)

  useEffect(() => () => {
    playbackRef.current?.stop()
    playbackRef.current = null
  }, [])

  const playEmoji = (emoji: MultiplayerEmoji) => {
    if (emoji.voIds.length === 0) return
    const index = emoji.voIds.length === 1 ? 0 : Math.floor(Math.random() * emoji.voIds.length)
    const voId = emoji.voIds[index]
    const handle = playVoiceUrl(getAudioUrl(voId, locale), () => {
      setPlayingId(current => (current === emoji.id ? null : current))
    })
    playbackRef.current = handle
    setPlayingId(emoji.id)
  }

  return (
    <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
      {emojis.map((emoji) => (
        <EmojiTile
          key={emoji.id}
          emoji={emoji}
          playing={playingId === emoji.id}
          onPlay={() => playEmoji(emoji)}
        />
      ))}
    </div>
  )
}

function EmojiTile({ emoji, playing, onPlay }: { emoji: MultiplayerEmoji; playing: boolean; onPlay: () => void }) {
  const [iconFailed, setIconFailed] = useState(false)
  const disabled = emoji.voIds.length === 0

  return (
    <button
      type="button"
      onClick={onPlay}
      disabled={disabled}
      aria-label={emoji.name}
      aria-pressed={playing}
      title={emoji.name}
      className={`flex flex-col items-center gap-1.5 p-2 rounded border transition-colors ${
        playing
          ? 'border-archive-gold bg-archive-gold/10'
          : 'border-archive-border bg-archive-file hover:border-archive-gold/40'
      } ${disabled ? 'opacity-50 cursor-default' : 'cursor-pointer'}`}
    >
      <div className="w-10 h-10 flex items-center justify-center">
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
      </div>
      <span className="text-[10px] text-archive-dust truncate max-w-full">{emoji.name}</span>
    </button>
  )
}
