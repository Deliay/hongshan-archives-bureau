import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react'
import VoicePlayer from './VoicePlayer'
import { stopActiveVoice } from '../lib/voicePlayback'

class MockAudio {
  static instances: MockAudio[] = []
  src: string
  currentTime = 0
  paused = false
  private listeners = new Map<string, (() => void)[]>()
  play = vi.fn(() => Promise.resolve())
  pause = vi.fn(() => {
    this.paused = true
  })

  constructor(src: string) {
    this.src = src
    MockAudio.instances.push(this)
  }

  addEventListener(type: string, cb: () => void) {
    const list = this.listeners.get(type) ?? []
    list.push(cb)
    this.listeners.set(type, list)
  }

  fire(type: string) {
    for (const cb of this.listeners.get(type) ?? []) cb()
  }
}

vi.stubGlobal('Audio', MockAudio)

describe('VoicePlayer', () => {
  beforeEach(() => {
    cleanup()
    stopActiveVoice()
    MockAudio.instances = []
  })

  afterEach(() => {
    cleanup()
    stopActiveVoice()
  })

  it('toggles play and pause', () => {
    render(<VoicePlayer voId="vo_001" locale="CN" />)
    const playButton = screen.getByRole('button', { name: 'Play' })
    fireEvent.click(playButton)
    expect(MockAudio.instances).toHaveLength(1)
    expect(MockAudio.instances[0].src).toContain('/audios/dialogs/vo/chinese/vo_001')
    expect(screen.getByRole('button', { name: 'Pause' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }))
    expect(MockAudio.instances[0].pause).toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Play' })).toBeTruthy()
  })

  it('resets to play state when audio ends', () => {
    render(<VoicePlayer voId="vo_001" locale="CN" />)
    fireEvent.click(screen.getByRole('button', { name: 'Play' }))
    act(() => {
      MockAudio.instances[0].fire('ended')
    })
    expect(screen.getByRole('button', { name: 'Play' })).toBeTruthy()
  })

  it('shows buffering state while audio is waiting and clears when playing', () => {
    render(<VoicePlayer voId="vo_001" locale="CN" />)
    fireEvent.click(screen.getByRole('button', { name: 'Play' }))
    const button = screen.getByRole('button', { name: 'Pause' })
    act(() => {
      MockAudio.instances[0].fire('waiting')
    })
    expect(button.getAttribute('aria-busy')).toBe('true')
    act(() => {
      MockAudio.instances[0].fire('playing')
    })
    expect(button.getAttribute('aria-busy')).toBe('false')
  })
})
