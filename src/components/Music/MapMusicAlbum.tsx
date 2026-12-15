import { useState } from 'react'
import { useI18n } from '../../i18n'
import { useMapMusicDetail } from '../../hooks/useData'
import { getMapMusicUrl } from '../../lib/audio'
import { appendAndPlay, useMusicPlayer, type MusicQueueItem } from '../../lib/musicPlayer'
import type { MapMusicDetail, MapMusicSummary, MapMusicTrack } from '../../lib/types'
import { ModeIcon, PlayIcon, PlayingIndicator } from './MusicIcons'

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60)
  const s = Math.floor(sec % 60)
  return `${m}:${String(s).padStart(2, '0')}`
}

function toQueueItem(track: MapMusicTrack, albumName: string): MusicQueueItem {
  return {
    id: track.id,
    name: track.name,
    albumName,
    duration: track.duration,
    iconUrl: track.iconUrl,
    iconType: track.iconType,
    url: getMapMusicUrl(track.wemId),
  }
}

function MapTrackRow({
  track,
  albumName,
  currentId,
  playing,
}: {
  track: MapMusicTrack
  albumName: string
  currentId: string | null
  playing: boolean
}) {
  const { t } = useI18n()
  const isCurrent = currentId === track.id
  return (
    <li className={`flex items-center gap-3 px-4 py-2 border-b border-archive-border last:border-b-0 ${isCurrent ? 'bg-archive-gold/10' : ''}`}>
      {track.iconType === 'mode' ? (
        <ModeIcon className={`w-4 h-4 shrink-0 ${isCurrent ? 'text-archive-gold' : 'text-archive-bronze'}`} />
      ) : (
        <img src={track.iconUrl} alt="" className="w-5 h-5 rounded object-contain shrink-0" />
      )}
      <span className={`flex-1 min-w-0 truncate text-sm font-mono ${isCurrent ? 'text-archive-gold' : 'text-archive-ivory'}`}>
        {track.name}
      </span>
      {isCurrent && playing && <PlayingIndicator />}
      {track.duration > 0 && (
        <span className="text-xs font-mono text-archive-lead shrink-0">{formatDuration(track.duration)}</span>
      )}
      <button
        type="button"
        aria-label={t('musicPlayer.play')}
        onClick={() => appendAndPlay([toQueueItem(track, albumName)])}
        className="w-7 h-7 flex items-center justify-center rounded hover:bg-archive-border transition-colors shrink-0"
      >
        <PlayIcon className={`w-3 h-3 ${isCurrent ? 'text-archive-gold' : 'text-archive-dust'}`} />
      </button>
    </li>
  )
}

function MapMusicDetailSections({ summary }: { summary: MapMusicSummary }) {
  const { t } = useI18n()
  const { data: detail, loading, error } = useMapMusicDetail(summary.levelId)
  const { queue, currentIndex, playing } = useMusicPlayer()
  const currentId = currentIndex >= 0 ? queue[currentIndex]?.id : null

  if (loading) {
    return <div className="p-4 text-xs text-archive-lead">{t('common.loadingArchive')}</div>
  }
  if (error) {
    return <div className="p-4 text-xs text-red-400">{t('common.loadFailed')}：{error}</div>
  }
  if (!detail) return null
  if (!detail.spaceship && detail.modes.length === 0) {
    return <div className="p-4 text-xs text-archive-lead">{t('common.empty')}</div>
  }
  const levelName = detail.levelName || summary.levelName || summary.levelId
  return <MapMusicDetailBody detail={detail} levelName={levelName} currentId={currentId} playing={playing} />
}

function MapMusicDetailBody({
  detail,
  levelName,
  currentId,
  playing,
}: {
  detail: MapMusicDetail
  levelName: string
  currentId: string | null
  playing: boolean
}) {
  const { t } = useI18n()
  return (
    <div className="border-t border-archive-border">
      {detail.spaceship && (
        <div>
          <div className="flex items-center gap-2 px-4 py-2 bg-archive-ink/40 border-b border-archive-border">
            <img src={detail.spaceship.iconUrl} alt="" className="w-5 h-5 rounded object-contain shrink-0" />
            <span className="text-xs font-bold text-archive-dust">{t('musicPlayer.spaceshipMusic')}</span>
            <span className="text-xs text-archive-lead">1</span>
          </div>
          <ul>
            <MapTrackRow
              track={detail.spaceship}
              albumName={`${levelName} · ${t('musicPlayer.spaceshipMusic')}`}
              currentId={currentId}
              playing={playing}
            />
          </ul>
        </div>
      )}
      {detail.modes.map((mode) => (
        <div key={mode.mode}>
          <div className="flex items-center gap-2 px-4 py-2 bg-archive-ink/40 border-b border-archive-border">
            <ModeIcon className="w-4 h-4 shrink-0 text-archive-bronze" />
            <span className="text-xs font-bold text-archive-dust">{mode.label}</span>
            <span className="text-xs text-archive-lead">{mode.tracks.length}</span>
          </div>
          <ul>
            {mode.tracks.map((track) => (
              <MapTrackRow
                key={track.id}
                track={track}
                albumName={`${levelName} · ${mode.label}`}
                currentId={currentId}
                playing={playing}
              />
            ))}
          </ul>
        </div>
      ))}
    </div>
  )
}

export default function MapMusicAlbum({ summary }: { summary: MapMusicSummary }) {
  const [expanded, setExpanded] = useState(false)
  const title = summary.levelName || summary.levelId
  return (
    <section className="rounded border border-archive-border bg-archive-file overflow-hidden">
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((prev) => !prev)}
        className="w-full flex items-center gap-4 p-4 text-left hover:bg-archive-border/20 transition-colors"
      >
        <svg
          className={`w-4 h-4 shrink-0 text-archive-dust transition-transform ${expanded ? 'rotate-90' : ''}`}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <polyline points="9 18 15 12 9 6" />
        </svg>
        <div className="min-w-0 flex-1">
          <h3 className="text-base font-bold text-archive-ivory truncate">{title}</h3>
          <p className="text-xs text-archive-lead mt-0.5">
            {summary.levelId === title ? summary.wemCount : `${summary.levelId} · ${summary.wemCount}`}
          </p>
        </div>
      </button>
      {expanded && <MapMusicDetailSections summary={summary} />}
    </section>
  )
}
