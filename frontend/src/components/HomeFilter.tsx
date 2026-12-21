import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { reverseGeocode, searchPlaces, type Place, type PlaceResult } from '../lib/geo'
import { useMediaQuery } from '../lib/useMediaQuery'
import { usePopoverDismiss } from '../lib/usePopoverDismiss'
import { HomeIcon, LocateIcon, PencilIcon, PinIcon, SearchIcon } from './Icons'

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
    // with a hometown set, the popover shows it and only offers the search after "edit"
    const [editing, setEditing] = useState(false)
    const showSearch = !home || editing
    const rootRef = useRef<HTMLDivElement>(null)
    const triggerRef = useRef<HTMLButtonElement>(null)
    const searchRef = useRef<HTMLInputElement>(null)
    const editRef = useRef<HTMLButtonElement>(null)
    const searchAbort = useRef<AbortController | null>(null)
    // bumped to ignore a pending geolocation answer after cancel/remove
    const locateRun = useRef(0)
    const popoverId = useId()
    const finePointer = useMediaQuery('(pointer: fine)')

    usePopoverDismiss(open, rootRef, triggerRef, setOpen)
    useEffect(() => {
        if (open && !home && finePointer) searchRef.current?.focus()
        // home is left out on purpose: only focus when the popover opens
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, finePointer])
    useEffect(() => () => searchAbort.current?.abort(), [])

    const resetSearch = () => {
        searchAbort.current?.abort()
        locateRun.current++
        setStatus('idle')
        setResults(null)
        setQuery('')
        setError(null)
    }

    const startEditing = () => {
        resetSearch()
        setEditing(true)
        // the user asked to type, so open the keyboard on touch devices too
        requestAnimationFrame(() => searchRef.current?.focus())
    }

    const stopEditing = () => {
        resetSearch()
        setEditing(false)
        requestAnimationFrame(() => editRef.current?.focus())
    }

    const choose = (place: Place) => {
        onChange({ name: place.name, lat: place.lat, lon: place.lon })
        resetSearch()
        setEditing(false)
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
        const run = ++locateRun.current
        navigator.geolocation.getCurrentPosition(
            async pos => {
                if (run !== locateRun.current) return
                const lat = roundCoord(pos.coords.latitude)
                const lon = roundCoord(pos.coords.longitude)
                const name = await reverseGeocode(lat, lon).catch(() => null)
                if (run !== locateRun.current) return
                setStatus('idle')
                choose({ name: name ?? 'My location', lat, lon })
            },
            err => {
                if (run !== locateRun.current) return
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
                    setEditing(false)
                    setOpen(v => !v)
                }}
            >
                <HomeIcon />
            </button>

            {open && (
                <div id={popoverId} className="filter-popover home-popover" role="dialog" aria-label="Your hometown">
                    <div className="home-intro">
                        <p className="home-title">{editing ? 'Change your hometown' : 'Your hometown'}</p>
                        {!home && (
                            <p className="home-hint">Adds a home marker to the map and shows how far away each race is.</p>
                        )}
                        {home && editing && (
                            <p className="home-hint">Currently <strong>{home.name}</strong>.</p>
                        )}
                    </div>

                    {home && !editing && (
                        <div className="home-current">
                            <HomeIcon />
                            <span className="home-current-text">
                                <span className="home-current-name">{home.name}</span>
                                <span className="home-current-detail">Distances are measured from here</span>
                            </span>
                            <button
                                ref={editRef}
                                type="button"
                                className="icon-btn"
                                aria-label="Change hometown"
                                title="Change hometown"
                                onClick={startEditing}
                            >
                                <PencilIcon />
                            </button>
                        </div>
                    )}

                    {showSearch && <>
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
                    </>}

                    {error && <p className="home-error" role="alert">{error}</p>}

                    <div className="filter-footer">
                        {editing ? (
                            <button type="button" className="btn-text" onClick={stopEditing}>
                                Cancel
                            </button>
                        ) : (
                            <button
                                type="button"
                                className="btn-text"
                                disabled={!home}
                                onClick={() => {
                                    onChange(null)
                                    resetSearch()
                                    requestAnimationFrame(() => searchRef.current?.focus())
                                }}
                            >
                                Remove
                            </button>
                        )}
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
