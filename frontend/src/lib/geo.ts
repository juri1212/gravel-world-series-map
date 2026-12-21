export type Place = { name: string, lat: number, lon: number }
export type PlaceResult = Place & { id: number, detail: string }

export const isPlaceOrNull = (v: unknown): v is Place | null => {
  if (v === null) return true
  if (typeof v !== 'object') return false
  const p = v as Record<string, unknown>
  return typeof p.name === 'string'
    && typeof p.lat === 'number' && Number.isFinite(p.lat)
    && typeof p.lon === 'number' && Number.isFinite(p.lon)
}

// Great-circle distance ("as the crow flies"), in km
export function distanceKm(a: { lat: number, lon: number }, b: { lat: number, lon: number }): number {
  const rad = (deg: number) => deg * Math.PI / 180
  const dLat = rad(b.lat - a.lat)
  const dLon = rad(b.lon - a.lon)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)))
}

const kmFormat = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 0 })

export function formatDistance(km: number): string {
  return `${kmFormat.format(Math.max(1, km))} km`
}

// Distance from home to an event, or null when either has no coordinates
export function distanceFrom(home: Place | null, ev: { lat?: number, lon?: number }): number | null {
  return home && ev.lat && ev.lon ? distanceKm(home, { lat: ev.lat, lon: ev.lon }) : null
}

// --- Nominatim (OpenStreetMap) ---
// Usage policy: no search-as-you-type, at most one request per second. The browser sends the
// Referer that identifies the app, and its Accept-Language picks the language of place names.
const NOMINATIM = 'https://nominatim.openstreetmap.org'

type NominatimAddress = Partial<Record<
  'city' | 'town' | 'village' | 'hamlet' | 'suburb' | 'municipality' | 'county' | 'state' | 'country' | 'country_code',
  string
>>
type NominatimPlace = {
  place_id: number
  lat: string
  lon: string
  name?: string
  display_name: string
  address?: NominatimAddress
}

// "Leuven, BE", matching how the race locations are written
function shortName(p: NominatimPlace): string {
  const a = p.address ?? {}
  const local = p.name || a.city || a.town || a.village || a.hamlet || a.suburb || a.municipality
    || a.county || a.state || a.country || p.display_name.split(',')[0]
  const cc = a.country_code?.toUpperCase()
  return cc && local !== a.country ? `${local}, ${cc}` : local
}

export async function searchPlaces(query: string, signal?: AbortSignal): Promise<PlaceResult[]> {
  const params = new URLSearchParams({ q: query, format: 'jsonv2', addressdetails: '1', limit: '6' })
  const res = await fetch(`${NOMINATIM}/search?${params}`, { signal })
  if (!res.ok) throw new Error(`Nominatim ${res.status}`)
  const list = await res.json() as NominatimPlace[]
  return list.map(p => ({
    id: p.place_id,
    name: shortName(p),
    detail: p.display_name,
    lat: Number(p.lat),
    lon: Number(p.lon),
  })).filter(p => Number.isFinite(p.lat) && Number.isFinite(p.lon))
}

// City-level name for a coordinate, e.g. from the browser's location
export async function reverseGeocode(lat: number, lon: number): Promise<string | null> {
  const params = new URLSearchParams({ lat: String(lat), lon: String(lon), format: 'jsonv2', addressdetails: '1', zoom: '10' })
  const res = await fetch(`${NOMINATIM}/reverse?${params}`)
  if (!res.ok) return null
  const p = await res.json() as NominatimPlace | { error: string }
  return 'place_id' in p ? shortName(p) : null
}
