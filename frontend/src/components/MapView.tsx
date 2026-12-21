import { MapContainer, TileLayer, Marker, Polyline, Popup, Tooltip, ZoomControl, useMap } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { useEffect, useRef } from 'react'
import { isPast, isSpecialRace, type RaceEvent } from '../lib/events'
import { distanceKm, formatDistance, type Place } from '../lib/geo'
import { ExternalIcon } from './Icons'

// Pure-CSS pins (styled in styles.css) so they follow the theme and selection state
function markerIcon(special: boolean, selected: boolean, past: boolean) {
    const cls = ['race-marker', special && 'is-special', selected && 'is-selected', past && 'is-past'].filter(Boolean).join(' ')
    return L.divIcon({
        className: 'race-marker-wrap',
        html: `<span class="${cls}"></span>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
        popupAnchor: [0, -4],
    })
}

// Same house as HomeIcon, inlined because divIcon and Leaflet controls take HTML strings
const HOME_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .7-1.5l7-6a2 2 0 0 1 2.6 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>'

const homeIcon = L.divIcon({
    className: 'home-marker-wrap',
    html: `<span class="home-marker">${HOME_SVG}</span>`,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
    tooltipAnchor: [0, -16],
})

const TILES = {
    light: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}',
    dark: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
}

// Keep fitted markers clear of the floating panel (desktop) or header (mobile)
const PANEL_PADDING = 420
const viewPadding = (isMobile: boolean) => ({
    paddingTopLeft: (isMobile ? [32, 110] : [PANEL_PADDING, 48]) as [number, number],
    paddingBottomRight: [48, 48] as [number, number],
})

type Props = {
    events: RaceEvent[]
    home?: Place | null
    selectedId?: string | null
    onSelect?: (id: string | null) => void
    isMobile?: boolean
    isDark?: boolean
}

export default function MapView({ events, home = null, selectedId = null, onSelect, isMobile = false, isDark = false }: Props) {
    const defaultCenter: [number, number] = [48.8566, 2.3522] // Europe center

    const bounds: [number, number][] = events
        .filter(e => e.lat && e.lon)
        .map(e => [e.lat!, e.lon!] as [number, number])
    // refs to marker instances by id
    const markerRefs = useRef<Record<string, L.Marker | null>>({})
    const selected = selectedId ? events.find(e => e.id === selectedId) : undefined

    return (
        <MapContainer center={defaultCenter} zoom={4} zoomControl={false} worldCopyJump style={{ height: '100%', width: '100%' }}>
            <TileLayer
                key={isDark ? 'dark' : 'light'}
                attribution='Tiles &copy; Esri &mdash; Esri, HERE, Garmin, &copy; OpenStreetMap contributors'
                url={isDark ? TILES.dark : TILES.light}
                maxZoom={16}
            />
            <ZoomControl position="bottomright" />
            {/* after ZoomControl, so Leaflet stacks it above the zoom buttons */}
            {home && <HomeControl lat={home.lat} lon={home.lon} name={home.name} isMobile={isMobile} />}
            {home && (
                <Marker position={[home.lat, home.lon]} icon={homeIcon} zIndexOffset={800} keyboard={false}>
                    <Tooltip direction="top" className="home-tooltip">{home.name}</Tooltip>
                </Marker>
            )}
            {/* straight line on the map; the distance itself is the great-circle one */}
            {home && selected?.lat && selected.lon && (
                <Polyline
                    positions={[[home.lat, home.lon], [selected.lat, selected.lon]]}
                    // className only applies at creation, so it can't go through pathOptions
                    className="home-route"
                    interactive={false}
                />
            )}
            {events.map(ev => ev.lat && ev.lon ? (
                <Marker
                    key={ev.id}
                    position={[ev.lat, ev.lon]}
                    icon={markerIcon(isSpecialRace(ev.name), selectedId === ev.id, isPast(ev))}
                    zIndexOffset={selectedId === ev.id ? 1000 : isSpecialRace(ev.name) ? 500 : 0}
                    ref={m => {
                        if (m) markerRefs.current[ev.id] = m as L.Marker
                        else markerRefs.current[ev.id] = null
                    }}
                    eventHandlers={{
                        click: () => onSelect && onSelect(ev.id),
                        // avoid opening popups on mobile; parent will show bottom card
                        popupopen: (e: L.LeafletEvent) => {
                            if (isMobile) {
                                try { (e.target as unknown as L.Marker).closePopup() } catch { void 0 }
                            } else {
                                if (onSelect) onSelect(ev.id)
                            }
                        },
                        // only clear selection when popup is closed on non-mobile
                        popupclose: () => {
                            if (isMobile) return
                            if (selectedId === ev.id) {
                                if (onSelect) onSelect(null)
                            }
                        }
                    }}
                >
                    <Popup className="map-popup" closeButton={false}>
                        {isSpecialRace(ev.name) && <div className="map-popup-eyebrow">Championship</div>}
                        <div className="map-popup-title">{ev.name}</div>
                        <div className="map-popup-meta">{ev.date}</div>
                        {ev.locationText && <div className="map-popup-meta">{ev.locationText}</div>}
                        {home && ev.lat && ev.lon && (
                            <div className="map-popup-meta">{formatDistance(distanceKm(home, { lat: ev.lat, lon: ev.lon }))} from {home.name}</div>
                        )}
                        {ev.link && (
                            <a className="map-popup-link" href={ev.link} target="_blank" rel="noopener noreferrer">
                                Event page <ExternalIcon />
                            </a>
                        )}
                    </Popup>
                </Marker>
            ) : null)}
            <FitBounds bounds={bounds} isMobile={isMobile} />
            <MapSelectionHandler markersRef={markerRefs} selectedId={selectedId} isMobile={isMobile} />
        </MapContainer>
    )
}

// MapContainer only reads `bounds` on mount, but events arrive asynchronously and
// change with the season filter, so refit whenever the set of coordinates changes.
function FitBounds({ bounds, isMobile }: { bounds: [number, number][], isMobile: boolean }) {
    const map = useMap()
    const key = JSON.stringify(bounds)
    useEffect(() => {
        const points = JSON.parse(key) as [number, number][]
        // container size may have changed after layout (sidebar, header)
        map.invalidateSize()
        if (!points.length) return
        const fit = () => map.fitBounds(points, { ...viewPadding(isMobile), maxZoom: 8 })
        // Leaflet silently drops a new view while a zoom animation runs, which ticking
        // several countries in quick succession triggers; refit once it has finished
        if ((map as unknown as { _animatingZoom?: boolean })._animatingZoom) {
            map.once('zoomend', fit)
            return () => { map.off('zoomend', fit) }
        }
        fit()
    }, [map, key, isMobile])
    return null
}

function MapSelectionHandler({ markersRef, selectedId, isMobile }: { markersRef: React.RefObject<Record<string, L.Marker | null>>, selectedId?: string | null, isMobile?: boolean }) {
    const map = useMap()
    useEffect(() => {
        if (!selectedId) return
        const marker = markersRef.current[selectedId]
        if (!marker) return

        // center map on marker and open popup (only on non-mobile)
        const latlng = marker.getLatLng()
        map.flyTo(latlng, Math.max(map.getZoom(), 8), { duration: 0.6 })
        if (!isMobile) {
            const maybe = marker as unknown as { openPopup?: () => void }
            maybe.openPopup?.()
        }
    }, [selectedId, markersRef, map, isMobile])
    return null
}

// Map button that flies back to the hometown, centred in the part of the map the panel leaves visible
function HomeControl({ lat, lon, name, isMobile }: { lat: number, lon: number, name: string, isMobile: boolean }) {
    const map = useMap()
    useEffect(() => {
        const control = new L.Control({ position: 'bottomright' })
        control.onAdd = () => {
            const bar = L.DomUtil.create('div', 'leaflet-bar leaflet-control leaflet-control-home')
            const btn = L.DomUtil.create('a', '', bar)
            btn.href = '#'
            btn.setAttribute('role', 'button')
            btn.title = `Back to ${name}`
            btn.setAttribute('aria-label', `Show hometown ${name} on the map`)
            btn.innerHTML = HOME_SVG
            L.DomEvent.disableClickPropagation(bar)
            L.DomEvent.on(btn, 'click', e => {
                L.DomEvent.preventDefault(e)
                const here = L.latLng(lat, lon)
                // a zero-size bounds zooms to maxZoom, so this keeps the zoom unless zoomed far out
                map.flyToBounds(L.latLngBounds(here, here), {
                    ...viewPadding(isMobile),
                    maxZoom: Math.max(map.getZoom(), 7),
                    duration: 0.8,
                })
            })
            return bar
        }
        control.addTo(map)
        return () => { control.remove() }
    }, [map, lat, lon, name, isMobile])
    return null
}
