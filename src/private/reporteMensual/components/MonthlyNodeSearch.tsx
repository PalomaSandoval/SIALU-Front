import { useEffect, useId, useRef, useState } from 'react';
import { Check, Search } from 'lucide-react';
import type { FilterOption } from './MonthlyFilterPicker.tsx';

const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es-MX');

export function MonthlyNodeSearch({ options, selectedLabel, onClear }: {
  options: FilterOption[]; selectedLabel?: string; onClear: () => void;
}) {
  const [query, setQuery] = useState(selectedLabel ?? '');
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const inputId = useId();
  const resultsId = useId();

  useEffect(() => setQuery(selectedLabel ?? ''), [selectedLabel]);
  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, [open]);

  const term = query.trim();
  const matches = term ? options.filter(option => normalize(`${option.label} ${option.detail ?? ''}`).includes(normalize(term))) : [];
  const visible = matches.slice(0, 100);
  const choose = (option: FilterOption) => {
    option.select();
    setQuery(option.label);
    input.current?.focus();
    setOpen(false);
  };

  return <div className="omx-node-search" ref={root}>
    <label htmlFor={inputId}>Buscar por nodo</label>
    <div className="omx-node-search-field"><Search size={18} aria-hidden="true" />
      <input id={inputId} ref={input} type="search" value={query} autoComplete="off"
        placeholder="Buscar por nombre o número de nodo" aria-controls={open && term ? resultsId : undefined}
        aria-expanded={open && !!term} aria-autocomplete="list" role="combobox"
        onFocus={() => setOpen(true)}
        onChange={event => {
          const next = event.target.value;
          setQuery(next);
          setOpen(true);
          if (!next && selectedLabel) onClear();
        }}
        onKeyDown={event => {
          if (event.key === 'Escape') setOpen(false);
          if (event.key === 'ArrowDown' && visible.length) { event.preventDefault(); root.current?.querySelector<HTMLButtonElement>('.omx-node-result')?.focus(); }
          if (event.key === 'Enter' && open && visible.length) { event.preventDefault(); choose(visible[0]); }
        }} />
    </div>
    {open && term && <div className="omx-node-results" id={resultsId} role="group" aria-label="Resultados de nodos">
      {visible.map(option => <button type="button" className="omx-node-result" key={option.key}
        onClick={() => choose(option)}>
        <span><strong>{option.label}</strong><small>{option.detail}</small></span>
        {option.selected && <Check size={16} aria-hidden="true" />}
      </button>)}
      {matches.length === 0 && <p>No se encontraron nodos.</p>}
      {matches.length > visible.length && <p>Escribe más para acotar los resultados.</p>}
    </div>}
  </div>;
}
