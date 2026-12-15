export function encodeMusicTrackId(id: string): string {
  return encodeURIComponent(id)
}

export function decodeMusicTrackId(value: string): string {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}
