import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { reverseGeocode, searchPlaces, type Place, type PlaceResult } from '../lib/geo'
import { useMediaQuery } from '../lib/useMediaQuery'
import { usePopoverDismiss } from '../lib/usePopoverDismiss'
import { HomeIcon, LocateIcon, PinIcon, SearchIcon } from './Icons'

type Props = {
    home: Place | null
    onChange: (home: Place | null) => void
}

type Status = 'idle' | 'searching' | 'locating'

// ~1 km precision is plenty for distances and keeps the exact position off the wire
const roundCoord = (n: number) => Math.round(n * 100) / 100

export default function HomeFilter({ home, onChange }: Props) {
    const [open, setOpen] = useState(false)
    const [query, setQuery] = useState('')
    const [results, setResults] = useState<PlaceResult[] | null>(null)
    const [status, setStatus] = useState<Status>('idle')
    const [error, setError] = useState<string | null>(null)
    const rootRef = useRef<HTMLDivElement>(null)
    const triggerRef = useRef<HTMLButtonElement>(null)
    const searchRef = useRef<HTMLInputElement>(null)
    const searchAbort = useRef<AbortController | null>(null)
    const popoverId = useId()
    const finePointer = useMediaQuery('(pointer: fine)')

    usePopoverDismiss(open, rootRef, triggerRef, setOpen)
    useEffect(() => {
        if (open && finePointer) searchRef.current?.focus()
    }, [open, finePointer])
    useEffect(() => () => searchAbort.current?.abort(), [])

    const choose = (place: Place) => {
        onChange({ name: place.name, lat: place.lat, lon: place.lon })
        setOpen(false)
        triggerRef.current?.focus()
    }

    const search = async (e: FormEvent) => {
        e.preventDefault()
        const q = query.trim()
        if (!q || status === 'searching') return
        searchAbort.current?.abort()
        const ctrl = new AbortController()
        searchAbort.current = ctrl
        setStatus('searching')
        setError(null)
        try {
            setResults(await searchPlaces(q, ctrl.signal))
        } catch {
            if (ctrl.signal.aborted) return
            setResults(null)
            setError('Search failed. Check your connection and try again.')
        }
        setStatus('idle')
    }

    const locate = () => {
        if (!('geolocation' in navigator)) {
            setError('Your browser cannot share its location.')
            return
        }
        setStatus('locating')
        setError(null)
        navigator.geolocation.getCurrentPosition(
            async pos => {
                const lat = roundCoord(pos.coords.latitude)
                const lon = roundCoord(pos.coords.longitude)
                const name = await reverseGeocode(lat, lon).catch(() => null)
                setStatus('idle')
                choose({ name: name ?? 'My location', lat, lon })
            },
            err => {
                setStatus('idle')
                setError(err.code === err.PERMISSION_DENIED
                    ? 'Location access was blocked. Search for your town instead.'
                    : 'Could not determine your location.')
            },
            { timeout: 15000, maximumAge: 10 * 60 * 1000 },
        )
    }

    const label = home ? `Hometown: ${home.name}` : 'Set your hometown'

    return (
        <div
            ref={rootRef}
            className="home-filter"
            onBlur={e => {
                if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false)
            }}
        >
            <button
                ref={triggerRef}
                type="button"
                className={`filter-trigger filter-trigger--icon${home ? ' is-active' : ''}`}
                aria-haspopup="dialog"
                aria-expanded={open}
                aria-controls={open ? popoverId : undefined}
                aria-label={label}
                title={label}
                onClick={() => {
                    setError(null)
                    setOpen(v => !v)
                }}
            >
                <HomeIcon />
            </button>

            {open && (
                <div id={popoverId} className="filter-popover home-popover" role="dialog" aria-label="Your hometown">
                    <div className="home-intro">
                        <p className="home-title">Your hometown</p>
                        <p className="home-hint">
                            {home
                                ? <>Showing distances from <strong>{home.name}</strong>.</>
                                : 'Adds a home marker to the map and shows how far away each race is.'}
                        </p>
                    </div>

                    <form className="filter-search" role="search" onSubmit={search}>
                        <SearchIcon />
                        <input
                            ref={searchRef}
                            type="search"
                            enterKeyHint="search"
                            placeholder="City or address"
                            aria-label="Search for a city or address"
                            value={query}
                            onChange={e => setQuery(e.target.value)}
                        />
                        {status === 'searching'
                            ? <span className="spinner" role="status" aria-label="Searching" />
                            : <button type="submit" className="btn-text btn-xs" disabled={!query.trim()}>Search</button>}
                    </form>

                    {results && (
                        <div className="filter-options" role="group" aria-label="Search results">
                            {results.map(r => (
                                <button key={r.id} type="button" className="filter-option home-result" onClick={() => choose(r)}>
                                    <PinIcon />
                                    <span className="home-result-text">
                                        <span className="home-result-name">{r.name}</span>
                                        <span className="home-result-detail">{r.detail}</span>
                                    </span>
                                </button>
                            ))}
                            {!results.length && <p className="filter-empty">No places found</p>}
                        </div>
                    )}

                    <button type="button" className="home-locate" onClick={locate} disabled={status === 'locating'}>
                        {status === 'locating' ? <span className="spinner" aria-hidden /> : <LocateIcon />}
                        {status === 'locating' ? 'Finding your location…' : 'Use my current location'}
                    </button>

                    {error && <p className="home-error" role="alert">{error}</p>}

                    <div className="filter-footer">
                        <button
                            type="button"
                            className="btn-text"
                            disabled={!home}
                            onClick={() => {
                                onChange(null)
                                setResults(null)
                                setQuery('')
                            }}
                        >
                            Remove
                        </button>
                        <button
                            type="button"
                            className="btn-primary btn-sm"
                            onClick={() => {
                                setOpen(false)
                                triggerRef.current?.focus()
                            }}
                        >
                            Done
                        </button>
                    </div>
                </div>
            )}
        </div>
    )
}
