import { useEffect, useId, useRef, useState } from 'react'
import { countryFlag, type CountryOption } from '../lib/countries'
import { useMediaQuery } from '../lib/useMediaQuery'
import { ChevronDownIcon, CloseIcon, GlobeIcon, SearchIcon } from './Icons'

type Props = {
    options: CountryOption[]
    selected: string[]
    onChange: (codes: string[]) => void
}

// case- and accent-insensitive, so "cote" finds "Côte d’Ivoire"
const normalize = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

export default function CountryFilter({ options, selected, onChange }: Props) {
    const [open, setOpen] = useState(false)
    const [query, setQuery] = useState('')
    const rootRef = useRef<HTMLDivElement>(null)
    const triggerRef = useRef<HTMLButtonElement>(null)
    const searchRef = useRef<HTMLInputElement>(null)
    const popoverId = useId()
    // on touch devices focusing the search would pop up the keyboard before anyone asked for it
    const finePointer = useMediaQuery('(pointer: fine)')

    useEffect(() => {
        if (!open) return
        if (finePointer) searchRef.current?.focus()
        const onPointerDown = (e: PointerEvent) => {
            if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
        }
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key !== 'Escape') return
            setOpen(false)
            triggerRef.current?.focus()
        }
        document.addEventListener('pointerdown', onPointerDown)
        document.addEventListener('keydown', onKeyDown)
        return () => {
            document.removeEventListener('pointerdown', onPointerDown)
            document.removeEventListener('keydown', onKeyDown)
        }
    }, [open, finePointer])

    const close = () => {
        setOpen(false)
        triggerRef.current?.focus()
    }

    const toggle = (code: string) =>
        onChange(selected.includes(code) ? selected.filter(c => c !== code) : [...selected, code])

    const selectedNames = options.filter(o => selected.includes(o.code)).map(o => o.name)
    const q = normalize(query.trim())
    const visible = q ? options.filter(o => normalize(o.name).includes(q) || o.code.toLowerCase() === q) : options

    return (
        <div
            ref={rootRef}
            className="country-filter"
            // tabbing out of the popover closes it (clicks outside are handled above)
            onBlur={e => {
                if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false)
            }}
        >
            <button
                ref={triggerRef}
                type="button"
                className={`filter-trigger${selected.length ? ' is-active' : ''}`}
                aria-haspopup="dialog"
                aria-expanded={open}
                aria-controls={open ? popoverId : undefined}
                aria-label={`Country filter: ${selectedNames.join(', ') || 'all countries'}`}
                disabled={!options.length}
                onClick={() => {
                    setQuery('')
                    setOpen(v => !v)
                }}
            >
                <GlobeIcon />
                <span className="filter-trigger-label">{selectedNames.join(', ') || 'All countries'}</span>
                {selected.length > 1 && <span className="filter-trigger-count" aria-hidden>{selected.length}</span>}
                <ChevronDownIcon className="filter-trigger-chevron" />
            </button>
            {selected.length > 0 && (
                <button
                    type="button"
                    className="icon-btn filter-clear"
                    aria-label="Clear country filter"
                    title="Clear country filter"
                    onClick={() => onChange([])}
                >
                    <CloseIcon />
                </button>
            )}

            {open && (
                <div id={popoverId} className="filter-popover" role="dialog" aria-label="Filter by country">
                    <label className="filter-search">
                        <SearchIcon />
                        <input
                            ref={searchRef}
                            type="search"
                            placeholder="Search countries"
                            aria-label="Search countries"
                            value={query}
                            onChange={e => setQuery(e.target.value)}
                        />
                    </label>
                    <div className="filter-options" role="group" aria-label="Countries">
                        {visible.map(o => (
                            <label key={o.code} className={`filter-option${o.count ? '' : ' is-empty'}`}>
                                <input type="checkbox" checked={selected.includes(o.code)} onChange={() => toggle(o.code)} />
                                <span className="filter-option-flag" aria-hidden>{countryFlag(o.code)}</span>
                                <span className="filter-option-name">{o.name}</span>
                                <span className="filter-option-count">
                                    {o.count}<span className="sr-only"> {o.count === 1 ? 'race' : 'races'}</span>
                                </span>
                            </label>
                        ))}
                        {!visible.length && <p className="filter-empty">No matching countries</p>}
                    </div>
                    <div className="filter-footer">
                        <button type="button" className="btn-text" disabled={!selected.length} onClick={() => onChange([])}>
                            Clear
                        </button>
                        <button type="button" className="btn-primary btn-sm" onClick={close}>
                            Done
                        </button>
                    </div>
                </div>
            )}
        </div>
    )
}
