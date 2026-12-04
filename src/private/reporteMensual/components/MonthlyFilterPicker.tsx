import { useEffect, useId, useRef, useState } from 'react';
import { Check, ChevronDown, Search } from 'lucide-react';

export type FilterOption = { key: string; label: string; detail?: string; selected: boolean; select: () => void };

const normalize = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es-MX');

/** A compact, searchable picker; long lists stay within the popover instead of covering the report. */
export function MonthlyFilterPicker({ label, value, options, disabled = false, minQueryLength = 0 }: {
  label: string; value: string; options: FilterOption[]; disabled?: boolean; minQueryLength?: number;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const root = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const menuId = useId();
  const searchLabel = label === 'Buscar por nodo' ? 'Buscar por nombre o número de nodo' : `Buscar ${label.toLocaleLowerCase('es-MX')}`;

  useEffect(() => {
    if (!open) return;
    search.current?.focus();
    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, [open]);

  const ready = query.trim().length >= minQueryLength;
  const matches = ready ? options.filter(option => normalize(`${option.label} ${option.detail ?? ''}`).includes(normalize(query.trim()))) : [];
  const visible = matches.slice(0, 100);

  return <div className="omx-filter" ref={root}>
    <span className="omx-filter-label">{label}</span>
    <button type="button" className="omx-filter-trigger" aria-label={`${label}: ${value}`} aria-expanded={open} disabled={disabled}
      aria-controls={open ? menuId : undefined} aria-haspopup="dialog" onClick={() => { setQuery(''); setOpen(previous => !previous); }}>
      <span>{value}</span><ChevronDown size={17} aria-hidden="true" />
    </button>
    {open && <div className="omx-filter-menu" id={menuId} role="dialog" aria-label={`Elegir ${label.toLocaleLowerCase('es-MX')}`}
      onKeyDown={event => { if (event.key === 'Escape') { setOpen(false); root.current?.querySelector<HTMLButtonElement>('.omx-filter-trigger')?.focus(); } }}>
      <div className="omx-filter-search"><Search size={17} aria-hidden="true" />
        <input ref={search} type="search" value={query} aria-label={searchLabel}
          placeholder={`${searchLabel}…`} onChange={event => setQuery(event.target.value)} />
      </div>
      <div className="omx-filter-options">
        {visible.map(option => <button type="button" key={option.key} className="omx-filter-option" aria-current={option.selected ? 'true' : undefined}
          onClick={() => { option.select(); setOpen(false); root.current?.querySelector<HTMLButtonElement>('.omx-filter-trigger')?.focus(); }}>
          <span><strong>{option.label}</strong>{option.detail && <small>{option.detail}</small>}</span>
          {option.selected && <Check size={16} aria-hidden="true" />}
        </button>)}
        {!ready && <p>Escribe un nombre o número de nodo para buscar.</p>}
        {ready && matches.length === 0 && <p>No se encontraron resultados.</p>}
        {matches.length > visible.length && <p>Escribe más para acotar los resultados.</p>}
      </div>
    </div>}
  </div>;
}
