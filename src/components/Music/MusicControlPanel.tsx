import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useI18n } from '../../i18n'
import { useMusicPlayer, togglePlay, playNext, playPrev, cyclePlayMode, seekMusic, type PlayMode } from '../../lib/musicPlayer'
import QueueList from './QueueList'
import { ModeIcon } from './MusicIcons'
import BufferingIndicator from '../ui/BufferingIndicator'

interface MusicControlPanelProps {
  onNavigate?: () => void
}

const MODE_LABEL_KEY: Record<PlayMode, string> = {
  loop: 'musicPlayer.modeLoop',
  shuffle: 'musicPlayer.modeShuffle',
  repeat: 'musicPlayer.modeRepeat',
}

function PlayModeIcon({ mode }: { mode: PlayMode }) {
  if (mode === 'shuffle') {
    return (
      <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <polyline points="16 3 21 3 21 8" />
        <line x1="4" y1="20" x2="21" y2="3" />
        <polyline points="21 16 21 21 16 21" />
        <line x1="15" y1="15" x2="21" y2="21" />
        <line x1="4" y1="4" x2="9" y2="9" />
      </svg>
    )
  }
  return (
    <span className="relative inline-flex items-center justify-center">
      <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <polyline points="17 1 21 5 17 9" />
        <path d="M3 11V9a4 4 0 0 1 4-4h14" />
        <polyline points="7 23 3 19 7 15" />
        <path d="M21 13v2a4 4 0 0 1-4 4H3" />
      </svg>
      {mode === 'repeat' && (
        <span className="absolute -top-1 -right-1.5 text-[7px] font-bold leading-none">1</span>
      )}
    </span>
  )
}

export default function MusicControlPanel({ onNavigate }: MusicControlPanelProps) {
  const { t } = useI18n()
  const navigate = useNavigate()
  const { queue, currentIndex, playing, buffering, currentTime, duration, playMode, soloTrack } = useMusicPlayer()
  const [queueOpen, setQueueOpen] = useState(false)
  const skipNavigateRef = useRef(false)
  const current = soloTrack ?? (currentIndex >= 0 ? queue[currentIndex] : null)

  const goPlaylist = () => {
    navigate('/archive/music')
    onNavigate?.()
  }

  const queueButton = (
    <button
      type="button"
      aria-label={t('musicPlayer.queue')}
      title={t('musicPlayer.queue')}
      onClick={(e) => { e.stopPropagation(); setQueueOpen(v => !v) }}
      className="w-5 h-5 flex items-center justify-center rounded hover:bg-archive-border transition-colors shrink-0"
    >
      <svg className={`w-3.5 h-3.5 ${queueOpen ? 'text-archive-gold' : 'text-archive-dust'}`} viewBox="0 0 24 24" fill="currentColor">
        <rect x="3" y="5" width="18" height="2" />
        <rect x="3" y="11" width="18" height="2" />
        <rect x="3" y="17" width="18" height="2" />
      </svg>
    </button>
  )

  return (
    <div className="relative">
      {queueOpen && (
        <div className="absolute bottom-full left-0 right-0 mb-2 max-h-64 overflow-auto rounded border border-archive-border bg-archive-file shadow-lg z-40">
          <QueueList onItemClick={() => setQueueOpen(false)} />
        </div>
      )}
      <div
        role="button"
        tabIndex={0}
        onPointerDown={(e) => { skipNavigateRef.current = Boolean((e.target as HTMLElement).closest('input')) }}
        onClick={(e) => {
          if (skipNavigateRef.current) return
          if ((e.target as HTMLElement).closest('input, button')) return
          goPlaylist()
        }}
        onKeyDown={(e) => { if (e.key === 'Enter') goPlaylist() }}
        className="w-full rounded border border-archive-border bg-archive-file px-3 py-2 cursor-pointer hover:border-archive-lead transition-colors"
      >
        {!current ? (
          <div className="flex items-center gap-2 text-sm text-archive-dust">
            <svg className="w-4 h-4 shrink-0 text-archive-lead" viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 3v10.55A4 4 0 1 0 14 17V7h4V3h-6z" />
            </svg>
            <span>{t('musicPlayer.title')}</span>
            <span className="text-xs text-archive-lead ml-auto">{t('musicPlayer.empty')}</span>
            {queueButton}
          </div>
        ) : (
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 min-w-0">
              {current.iconType === 'mode' ? (
                <ModeIcon className="w-4 h-4 shrink-0 text-archive-bronze" />
              ) : current.iconUrl ? (
                <img src={current.iconUrl} alt="" className="w-6 h-6 rounded shrink-0 object-contain" />
              ) : (
                <svg className="w-4 h-4 shrink-0 text-archive-gold" viewBox="0 0 24 24" fill="currentColor">
                  <rect x="9" y="2" width="6" height="12" rx="3" />
                  <path d="M5 10a7 7 0 0 0 14 0h-2a5 5 0 0 1-10 0H5z" />
                  <rect x="11" y="17" width="2" height="4" />
                </svg>
              )}
              <div className="min-w-0">
                <p className="text-xs text-archive-ivory truncate">{current.name}</p>
                <div className="flex items-center gap-1 min-w-0 text-[10px] text-archive-lead">
                  <span className="truncate">
                    {current.kind === 'voice' ? `${t('musicPlayer.voice')} · ${current.albumName}` : current.albumName}
                  </span>
                  {buffering && <BufferingIndicator label={t('musicPlayer.buffering')} className="shrink-0 text-archive-gold" />}
                </div>
              </div>
              <div className="ml-auto">{queueButton}</div>
            </div>
            <input
              type="range"
              min={0}
              max={duration > 0 ? duration : 0}
              step={0.1}
              value={duration > 0 ? Math.min(currentTime, duration) : 0}
              disabled={duration <= 0}
              aria-label={t('musicPlayer.progress')}
              onKeyDown={(e) => e.stopPropagation()}
              onChange={(e) => seekMusic(Number(e.target.value))}
              className="w-full h-1 accent-archive-gold cursor-pointer disabled:cursor-default"
            />
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                aria-label={t('musicPlayer.previous')}
                disabled={Boolean(soloTrack)}
                onClick={(e) => { e.stopPropagation(); playPrev() }}
                className="w-6 h-6 flex items-center justify-center rounded hover:bg-archive-border transition-colors disabled:opacity-30 disabled:hover:bg-transparent"
              >
                <svg className="w-3 h-3 text-archive-dust" viewBox="0 0 24 24" fill="currentColor">
                  <polygon points="19,20 9,12 19,4" />
                  <rect x="5" y="4" width="2" height="16" />
                </svg>
              </button>
              <button
                type="button"
                aria-label={playing ? t('musicPlayer.pause') : t('musicPlayer.play')}
                aria-busy={buffering}
                title={buffering ? t('musicPlayer.buffering') : undefined}
                onClick={(e) => { e.stopPropagation(); togglePlay() }}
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
                  <svg className="w-3 h-3 text-archive-gold" viewBox="0 0 24 24" fill="currentColor">
                    <polygon points="5,3 19,12 5,21" />
                  </svg>
                )}
              </button>
              <button
                type="button"
                aria-label={t('musicPlayer.next')}
                disabled={Boolean(soloTrack)}
                onClick={(e) => { e.stopPropagation(); playNext() }}
                className="w-6 h-6 flex items-center justify-center rounded hover:bg-archive-border transition-colors disabled:opacity-30 disabled:hover:bg-transparent"
              >
                <svg className="w-3 h-3 text-archive-dust" viewBox="0 0 24 24" fill="currentColor">
                  <polygon points="5,4 15,12 5,20" />
                  <rect x="17" y="4" width="2" height="16" />
                </svg>
              </button>
              <button
                type="button"
                aria-label={t(MODE_LABEL_KEY[playMode])}
                title={t(MODE_LABEL_KEY[playMode])}
                disabled={Boolean(soloTrack)}
                onClick={(e) => { e.stopPropagation(); cyclePlayMode() }}
                className={`w-6 h-6 flex items-center justify-center rounded hover:bg-archive-border transition-colors disabled:opacity-30 disabled:hover:bg-transparent ${playMode === 'loop' ? 'text-archive-dust' : 'text-archive-gold'}`}
              >
                <PlayModeIcon mode={playMode} />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
