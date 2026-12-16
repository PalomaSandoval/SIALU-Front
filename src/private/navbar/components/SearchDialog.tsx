import type { RefObject } from 'react';
import { Search, X } from 'lucide-react';
import { NavLink } from 'react-router-dom';

interface PageResult { path: string; title: string; section: string }

/** Page search (Ctrl+K). The navbar keeps the open state and the query, so the query survives closing the dialog. */
export default function SearchDialog({ inputRef, query, onQueryChange, results, onClose, onSelect }: {
  inputRef: RefObject<HTMLInputElement | null>; query: string; onQueryChange: (value: string) => void; results: PageResult[]; onClose: () => void; onSelect: () => void;
}) {
  return <div className="navbar-search-overlay" onPointerDown={event => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="navbar-search-dialog" role="dialog" aria-modal="true" aria-label="Buscar páginas">
        <div className="navbar-search-field"><Search size={19} aria-hidden="true" />
          <input ref={inputRef} type="search" value={query} onChange={event => onQueryChange(event.target.value)} placeholder="Buscar páginas…" aria-label="Buscar páginas" />
          <button type="button" onClick={onClose} aria-label="Cerrar búsqueda"><X size={18} aria-hidden="true" /></button>
        </div>
        <div className="navbar-search-results">
          {results.length ? results.map(page => <NavLink key={page.path} to={page.path} onClick={onSelect}>
            <span>{page.title}</span>{page.section && <small>{page.section}</small>}
          </NavLink>) : <p>No se encontraron páginas.</p>}
        </div>
      </div>
    </div>;
}
