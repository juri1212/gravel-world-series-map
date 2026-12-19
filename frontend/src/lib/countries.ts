import { countryOf, type RaceEvent } from './events'

export type CountryOption = { code: string, name: string, count: number }

const regionNames = new Intl.DisplayNames(['en'], { type: 'region' })

// "BE" -> "Belgium"; falls back to the code for anything Intl doesn't know
export function countryName(code: string): string {
  try {
    return regionNames.of(code) ?? code
  } catch {
    return code
  }
}

// "BE" -> 🇧🇪 via regional indicator symbols
export function countryFlag(code: string): string {
  return String.fromCodePoint(...[...code].map(c => 0x1f1e6 + c.charCodeAt(0) - 65))
}

// Countries that have races in `events`, with counts, sorted by name.
// Selected countries stay listed (count 0) even when the current season has none, so they can be unticked.
export function countryOptions(events: RaceEvent[], selected: string[]): CountryOption[] {
  const counts = new Map<string, number>()
  for (const ev of events) {
    const code = countryOf(ev)
    if (code) counts.set(code, (counts.get(code) ?? 0) + 1)
  }
  for (const code of selected) if (!counts.has(code)) counts.set(code, 0)
  return [...counts]
    .map(([code, count]) => ({ code, name: countryName(code), count }))
    .sort((a, b) => a.name.localeCompare(b.name, 'en'))
}
