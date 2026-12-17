import { useSyncExternalStore } from 'react'
import { getAudioUrl, getMusicUrl } from './audio'

export interface VoicePayload {
  voId: string
  locale: string
  lineKey: string
  dialogText: string
}

export interface MusicQueueItem {
  id: string
  name: string
  albumName: string
  duration: number
  iconUrl: string
  iconType?: 'spaceship' | 'mode'
  url?: string
  kind?: 'music' | 'voice'
  voice?: VoicePayload
}

export type PlayMode = 'loop' | 'shuffle' | 'repeat'

export interface MusicPlayerState {
  queue: MusicQueueItem[]
  currentIndex: number
  playing: boolean
  buffering: boolean
  currentTime: number
  duration: number
  playMode: PlayMode
  soloTrack: MusicQueueItem | null
}

interface SavedQueueState {
  queue: MusicQueueItem[]
  currentIndex: number
  currentTime: number
  duration: number
}

let state: MusicPlayerState = {
  queue: [],
  currentIndex: -1,
  playing: false,
  buffering: false,
  currentTime: 0,
  duration: 0,
  playMode: 'loop',
  soloTrack: null,
}
let savedQueueState: SavedQueueState | null = null
const listeners = new Set<() => void>()
let audio: HTMLAudioElement | null = null

function emit() {
  for (const l of listeners) l()
}

function setState(patch: Partial<MusicPlayerState>) {
  state = { ...state, ...patch }
  emit()
}

export function getMusicPlayerSnapshot(): MusicPlayerState {
  return state
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function teardown() {
  if (audio) {
    audio.pause()
    audio = null
  }
}

function randomIndex(from: number, length: number): number {
  if (length <= 1) return from
  let i = from
  while (i === from) i = Math.floor(Math.random() * length)
  return i
}

function trackUrl(track: MusicQueueItem): string {
  if (track.kind === 'voice' && track.voice) return getAudioUrl(track.voice.voId, track.voice.locale)
  if (track.url) return track.url
  return getMusicUrl(track.id)
}

function setAudioTime(target: HTMLAudioElement, time: number) {
  try {
    target.currentTime = time
  } catch {
    return
  }
}

function playAudio(target: HTMLAudioElement) {
  const result = target.play()
  if (result && typeof result.then === 'function') {
    result.then(() => {
      if (audio === target && state.playing) setState({ buffering: false })
    }).catch(() => {
      if (audio === target) setState({ playing: false, buffering: false })
    })
  }
}

function setupAudio(
  track: MusicQueueItem,
  options: {
    autoplay?: boolean
    startTime?: number
    onEnded: () => void
    onError: () => void
  },
) {
  teardown()
  const currentAudio = new Audio(trackUrl(track))
  audio = currentAudio
  const startTime = options.startTime ?? 0
  if (startTime > 0) setAudioTime(currentAudio, startTime)
  currentAudio.addEventListener('loadedmetadata', () => {
    if (audio !== currentAudio) return
    if (startTime > 0 && Math.abs(currentAudio.currentTime - startTime) > 0.5) {
      setAudioTime(currentAudio, startTime)
    }
    setState({ duration: currentAudio.duration })
  })
  currentAudio.addEventListener('timeupdate', () => {
    if (audio === currentAudio) setState({ currentTime: currentAudio.currentTime })
  })
  currentAudio.addEventListener('playing', () => {
    if (audio === currentAudio) setState({ buffering: false })
  })
  currentAudio.addEventListener('waiting', () => {
    if (audio === currentAudio && state.playing) setState({ buffering: true })
  })
  currentAudio.addEventListener('stalled', () => {
    if (audio === currentAudio && state.playing) setState({ buffering: true })
  })
  currentAudio.addEventListener('seeking', () => {
    if (audio === currentAudio && state.playing) setState({ buffering: true })
  })
  currentAudio.addEventListener('seeked', () => {
    if (audio === currentAudio && state.playing) setState({ buffering: false })
  })
  currentAudio.addEventListener('ended', () => {
    if (audio === currentAudio) options.onEnded()
  })
  currentAudio.addEventListener('error', () => {
    if (audio === currentAudio) options.onError()
  })
  if (options.autoplay !== false) {
    setState({ buffering: true })
    playAudio(currentAudio)
  } else {
    setState({ buffering: false })
  }
}

function playTrack(index: number, options?: { autoplay?: boolean; startTime?: number }) {
  const track = state.queue[index]
  if (!track) return
  setupAudio(track, {
    autoplay: options?.autoplay,
    startTime: options?.startTime,
    onEnded: () => {
      const len = state.queue.length
      if (len === 0) {
        teardown()
        setState({ currentIndex: -1, playing: false, buffering: false, currentTime: 0, duration: 0 })
        return
      }
      if (state.playMode === 'repeat') {
        playTrack(state.currentIndex)
        setState({ currentTime: 0, duration: 0 })
        return
      }
      const next = state.playMode === 'shuffle' ? randomIndex(state.currentIndex, len) : (state.currentIndex + 1) % len
      playTrack(next)
      setState({ currentIndex: next, currentTime: 0, duration: 0 })
    },
    onError: () => {
      const next = state.currentIndex + 1
      if (next < state.queue.length) {
        playTrack(next)
        setState({ currentIndex: next, currentTime: 0, duration: 0 })
      } else {
        teardown()
        setState({ currentIndex: -1, playing: false, buffering: false, currentTime: 0, duration: 0 })
      }
    },
  })
}

function playSoloAudio(track: MusicQueueItem) {
  setupAudio(track, {
    onEnded: () => {
      playSoloAudio(track)
      setState({ currentTime: 0, duration: 0 })
    },
    onError: () => {
      teardown()
      setState({ playing: false, buffering: false, currentTime: 0, duration: 0 })
    },
  })
}

function clearSoloForQueueAction() {
  if (state.soloTrack === null) return
  savedQueueState = null
  state = { ...state, soloTrack: null }
}

export function playSoloTrack(track: MusicQueueItem) {
  if (state.soloTrack === null) {
    savedQueueState = {
      queue: state.queue,
      currentIndex: state.currentIndex,
      currentTime: state.currentTime,
      duration: state.duration,
    }
  }
  state = { ...state, soloTrack: track, playing: false, buffering: true, currentTime: 0, duration: 0 }
  playSoloAudio(track)
  setState({ playing: true })
}

export function exitSoloTrack() {
  if (state.soloTrack === null) return
  const saved = savedQueueState
  savedQueueState = null
  teardown()
  if (!saved || saved.queue.length === 0 || saved.currentIndex < 0 || saved.currentIndex >= saved.queue.length) {
    setState({ soloTrack: null, playing: false, buffering: false, currentTime: 0, duration: 0 })
    return
  }
  state = {
    ...state,
    soloTrack: null,
    queue: saved.queue,
    currentIndex: saved.currentIndex,
    playing: false,
    buffering: false,
    currentTime: saved.currentTime,
    duration: saved.duration,
  }
  playTrack(saved.currentIndex, { autoplay: false, startTime: saved.currentTime })
  setState({ soloTrack: null, playing: false, buffering: false, currentTime: saved.currentTime, duration: saved.duration })
}

export function appendAndPlay(items: MusicQueueItem[]) {
  if (items.length === 0) return
  clearSoloForQueueAction()
  const startIndex = state.queue.length
  state = { ...state, queue: [...state.queue, ...items], currentIndex: startIndex, playing: false, currentTime: 0, duration: 0 }
  playTrack(startIndex)
  setState({ playing: true })
}

export function playQueue(items: MusicQueueItem[], startIndex: number) {
  if (items.length === 0) return
  clearSoloForQueueAction()
  state = { ...state, queue: items, currentIndex: startIndex, playing: false, currentTime: 0, duration: 0 }
  playTrack(startIndex)
  setState({ playing: true })
}

export function playAt(index: number) {
  if (index < 0 || index >= state.queue.length) return
  clearSoloForQueueAction()
  playTrack(index)
  setState({ currentIndex: index, playing: true, currentTime: 0, duration: 0 })
}

export function seekMusic(time: number) {
  if (!audio || !Number.isFinite(time)) return
  const max = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : state.duration
  const clamped = Math.max(0, Math.min(time, max > 0 ? max : 0))
  audio.currentTime = clamped
  setState({ currentTime: clamped })
}

export function togglePlay() {
  if (!audio) return
  if (state.playing) {
    audio.pause()
    setState({ playing: false, buffering: false })
  } else {
    setState({ playing: true, buffering: true })
    playAudio(audio)
  }
}

export function playNext() {
  if (state.soloTrack) return
  const len = state.queue.length
  if (len === 0) return
  const next = state.playMode === 'shuffle' ? randomIndex(state.currentIndex, len) : (state.currentIndex + 1) % len
  playTrack(next)
  setState({ currentIndex: next, playing: true, currentTime: 0, duration: 0 })
}

export function playPrev() {
  if (state.soloTrack) return
  const len = state.queue.length
  if (len === 0) return
  const prev = (state.currentIndex - 1 + len) % len
  playTrack(prev)
  setState({ currentIndex: prev, playing: true, currentTime: 0, duration: 0 })
}

const MODE_ORDER: PlayMode[] = ['loop', 'shuffle', 'repeat']

export function cyclePlayMode() {
  const idx = MODE_ORDER.indexOf(state.playMode)
  setState({ playMode: MODE_ORDER[(idx + 1) % MODE_ORDER.length] })
}

export function pauseMusic() {
  if (audio && state.playing) {
    audio.pause()
    setState({ playing: false, buffering: false })
  }
}

export function stopMusic() {
  savedQueueState = null
  teardown()
  setState({ queue: [], currentIndex: -1, playing: false, buffering: false, currentTime: 0, duration: 0, soloTrack: null })
}

export const clearQueue = stopMusic

export function useMusicPlayer(): MusicPlayerState {
  return useSyncExternalStore(subscribe, getMusicPlayerSnapshot)
}
