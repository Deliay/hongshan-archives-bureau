export function PlayIcon({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor">
      <polygon points="5,3 19,12 5,21" />
    </svg>
  )
}

export function PlayingIndicator() {
  return (
    <span className="flex items-end gap-0.5 h-3" aria-hidden="true">
      <span className="w-0.5 bg-archive-gold animate-pulse" style={{ height: '60%' }} />
      <span className="w-0.5 bg-archive-gold animate-pulse" style={{ height: '100%', animationDelay: '0.2s' }} />
      <span className="w-0.5 bg-archive-gold animate-pulse" style={{ height: '40%', animationDelay: '0.4s' }} />
    </span>
  )
}

export function ModeIcon({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <rect x="3" y="9" width="2" height="6" rx="1" />
      <rect x="6.5" y="5" width="2" height="14" rx="1" />
      <rect x="10" y="2" width="2" height="20" rx="1" />
      <rect x="13.5" y="6" width="2" height="12" rx="1" />
      <rect x="17" y="4" width="2" height="16" rx="1" />
      <rect x="20.5" y="10" width="1.5" height="4" rx="0.75" />
    </svg>
  )
}
