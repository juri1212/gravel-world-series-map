import { useEffect, useState, type Dispatch, type SetStateAction } from 'react'

const PREFIX = 'gws:'

// Storage can be missing or throw (private mode, blocked site data), and old values may no longer
// match the current shape, so anything unreadable falls back to the default.
function read<T>(key: string, isValid: (v: unknown) => v is T): T | undefined {
  try {
    const raw = localStorage.getItem(PREFIX + key)
    if (raw === null) return undefined
    const value: unknown = JSON.parse(raw)
    return isValid(value) ? value : undefined
  } catch {
    return undefined
  }
}

// useState that survives reloads and later visits
export function usePersistentState<T>(
  key: string,
  initial: T,
  isValid: (v: unknown) => v is T,
): [T, Dispatch<SetStateAction<T>>] {
  const [value, setValue] = useState<T>(() => read(key, isValid) ?? initial)
  useEffect(() => {
    try {
      localStorage.setItem(PREFIX + key, JSON.stringify(value))
    } catch {
      // not persisted this time; the in-memory state still works
    }
  }, [key, value])
  return [value, setValue]
}

export const isStringOrNull = (v: unknown): v is string | null => v === null || typeof v === 'string'

export const isCountryCodes = (v: unknown): v is string[] =>
  Array.isArray(v) && v.every(c => typeof c === 'string' && /^[A-Z]{2}$/.test(c))
