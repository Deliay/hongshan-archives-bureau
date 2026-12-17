import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, act, cleanup } from '@testing-library/react'
import QueueList from './QueueList'
import { I18nProvider } from '../../i18n'
import { appendAndPlay, stopMusic } from '../../lib/musicPlayer'

class MockAudio {
  static instances: MockAudio[] = []
  src = ''
  currentTime = 0
  duration = 0
  private handlers = new Map<string, (() => void)[]>()
  constructor(src?: string) {
    this.src = src ?? ''
    MockAudio.instances.push(this)
  }
  addEventListener(type: string, fn: () => void) {
    this.handlers.set(type, [...(this.handlers.get(type) ?? []), fn])
  }
  play() { return new Promise<void>(() => {}) }
  pause() {}
  emit(type: string) { for (const fn of this.handlers.get(type) ?? []) fn() }
}

vi.stubGlobal('Audio', MockAudio)

describe('QueueList buffering state', () => {
  beforeEach(() => {
    MockAudio.instances = []
    stopMusic()
  })

  afterEach(() => {
    cleanup()
    stopMusic()
  })

  it('shows buffering status on the current queue item until playing', () => {
    appendAndPlay([{ id: 'm1', name: '曲目一', albumName: '专辑', duration: 100, iconUrl: '' }])
    render(
      <I18nProvider locale="CN">
        <QueueList />
      </I18nProvider>,
    )

    expect(screen.getByText('缓冲中')).toBeTruthy()
    act(() => {
      MockAudio.instances[0].emit('playing')
    })
    expect(screen.queryByText('缓冲中')).toBeNull()
    act(() => {
      MockAudio.instances[0].emit('waiting')
    })
    expect(screen.getByText('缓冲中')).toBeTruthy()
  })
})
