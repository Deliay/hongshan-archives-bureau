interface BufferingIndicatorProps {
  label?: string
  className?: string
}

export default function BufferingIndicator({ label, className = '' }: BufferingIndicatorProps) {
  return (
    <span
      role={label ? 'status' : undefined}
      aria-label={label}
      className={`inline-flex items-center gap-1 ${className}`}
    >
      <span
        aria-hidden="true"
        className="inline-block w-3 h-3 rounded-full border-2 border-current border-t-transparent animate-spin shrink-0"
      />
      {label && <span>{label}</span>}
    </span>
  )
}
