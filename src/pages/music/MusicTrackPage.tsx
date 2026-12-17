import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useI18n } from '../../i18n'
import { useMusicTrack } from '../../hooks/useData'
import { checkAudioUrl, getMusicUrl } from '../../lib/audio'
import { decodeMusicTrackId } from '../../lib/musicTrack'
import { exitSoloTrack, pauseMusic, playSoloTrack, seekMusic, togglePlay, useMusicPlayer, type MusicQueueItem } from '../../lib/musicPlayer'
import { DetailSkeleton } from '../../components/ui/DetailSkeleton'
import { Badge } from '../../components/ui/Badge'
import { ModeIcon, PlayIcon } from '../../components/Music/MusicIcons'
import BufferingIndicator from '../../components/ui/BufferingIndicator'

function formatDuration(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '0:00'
  const m = Math.floor(sec / 60)
  const s = Math.floor(sec % 60)
  return `${m}:${String(s).padStart(2, '0')}`
}

export default function MusicTrackPage() {
  const { trackId } = useParams<{ trackId: string }>()
  const id = trackId ? decodeMusicTrackId(trackId) : ''
  const { t } = useI18n()
  const { data: track, loading, error } = useMusicTrack(id)
  const { soloTrack, playing, buffering, currentTime, duration } = useMusicPlayer()
  const [availabilityState, setAvailabilityState] = useState<{ id: string; ok: boolean } | null>(null)
  const availability = track && availabilityState?.id === track.id ? availabilityState.ok : null

  useEffect(() => {
    pauseMusic()
  }, [])

  useEffect(() => {
    if (!track) return
    if (track.source !== 'album') {
      setAvailabilityState({ id: track.id, ok: true })
      return
    }
    let cancelled = false
    setAvailabilityState(null)
    checkAudioUrl(getMusicUrl(track.id)).then((ok) => {
      if (!cancelled) setAvailabilityState({ id: track.id, ok })
    })
    return () => { cancelled = true }
  }, [track])

  const queueItem = useMemo<MusicQueueItem | null>(() => {
    if (!track) return null
    return {
      id: track.id,
      name: track.name,
      albumName: track.albumName,
      duration: track.duration,
      iconUrl: track.iconUrl,
      iconType: track.iconType,
      url: track.url,
    }
  }, [track])

  useEffect(() => {
    if (!queueItem || availability !== true) return
    playSoloTrack(queueItem)
    return () => exitSoloTrack()
  }, [queueItem, availability])

  if (loading) return <DetailSkeleton />
  if (error) return <div className="text-red-400 text-sm">{t('common.loadFailed')}：{error}</div>
  if (!track || !queueItem) {
    return <div className="text-archive-dust text-sm">{t('common.notFound', { name: t('musicPlayer.track') })}</div>
  }

  const active = soloTrack?.id === track.id
  const isPlaying = active && playing
  const isBuffering = active && buffering
  const maxDuration = active && duration > 0 ? duration : track.duration
  const progressTime = active ? Math.min(currentTime, maxDuration || 0) : 0
  const unavailable = availability === false

  const handlePlay = () => {
    if (availability !== true) return
    if (active) {
      togglePlay()
      return
    }
    playSoloTrack(queueItem)
  }

  return (
    <div className="max-w-2xl space-y-6">
      <Link to="/archive/music" className="inline-flex items-center gap-1.5 text-sm text-archive-dust hover:text-archive-gold transition-colors">
        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="15 18 9 12 15 6" />
        </svg>
        {t('musicPlayer.backToMusic')}
      </Link>
      <section className="rounded border border-archive-border bg-archive-file p-6">
        <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6">
          <div className="w-40 h-40 rounded border border-archive-border bg-archive-ink flex items-center justify-center overflow-hidden shrink-0">
            {track.iconType === 'mode' ? (
              <ModeIcon className="w-20 h-20 text-archive-bronze" />
            ) : (
              <img src={track.iconUrl} alt={track.name} className="w-full h-full object-contain p-3" />
            )}
          </div>
          <div className="min-w-0 flex-1 text-center sm:text-left">
            <div className="flex items-center justify-center sm:justify-start gap-2 flex-wrap">
              <h2 className="font-display text-2xl font-bold text-archive-ivory break-words">{track.name}</h2>
              <Badge variant="ghost">{t('musicPlayer.track')}</Badge>
            </div>
            <p className="text-sm text-archive-dust mt-2 break-words">{track.albumName}</p>
            {track.duration > 0 && (
              <p className="text-xs font-mono text-archive-lead mt-1">{formatDuration(track.duration)}</p>
            )}
            <p className="text-xs text-archive-lead mt-3">{t('musicPlayer.soloHint')}</p>
          </div>
        </div>
        <div className="mt-8 space-y-4">
          <div className="flex items-center justify-center sm:justify-start gap-3">
            <button
              type="button"
              aria-label={isPlaying ? t('musicPlayer.pause') : t('musicPlayer.play')}
              aria-busy={isBuffering}
              disabled={availability !== true}
              title={unavailable ? t('musicPlayer.unavailable') : undefined}
              onClick={handlePlay}
              className="flex items-center gap-2 px-5 py-2.5 rounded border border-archive-gold/60 text-archive-gold hover:bg-archive-gold/10 transition-colors disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:bg-transparent"
            >
              {isBuffering ? (
                <BufferingIndicator className="w-4 h-4 text-archive-gold" />
              ) : isPlaying ? (
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
                  <rect x="6" y="4" width="4" height="16" />
                  <rect x="14" y="4" width="4" height="16" />
                </svg>
              ) : (
                <PlayIcon className="w-4 h-4" />
              )}
              <span>{isBuffering ? t('musicPlayer.buffering') : isPlaying ? t('musicPlayer.pause') : t('musicPlayer.play')}</span>
            </button>
            {unavailable && (
              <span className="text-xs text-red-400">{t('musicPlayer.unavailable')}</span>
            )}
          </div>
          <div className="space-y-1.5">
            <input
              type="range"
              min={0}
              max={maxDuration > 0 ? maxDuration : 0}
              step={0.1}
              value={maxDuration > 0 ? progressTime : 0}
              disabled={!active || maxDuration <= 0}
              aria-label={t('musicPlayer.progress')}
              onChange={(e) => seekMusic(Number(e.target.value))}
              className="w-full h-1 accent-archive-gold cursor-pointer disabled:cursor-default"
            />
            <div className="flex justify-between text-xs font-mono text-archive-lead">
              <span>{formatDuration(progressTime)}</span>
              <span>{maxDuration > 0 ? formatDuration(maxDuration) : '--:--'}</span>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
