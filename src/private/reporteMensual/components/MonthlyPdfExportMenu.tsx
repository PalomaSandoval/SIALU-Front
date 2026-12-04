import { useEffect, useId, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';

export function MonthlyPdfExportMenu({ disabled, busy, onExport }: {
  disabled: boolean; busy: boolean; onExport: (withCharts: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const [withCharts, setWithCharts] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, [open]);

  return <div className="omx-pdf-export" ref={root}>
    <button type="button" className="omx-pdf-trigger" disabled={disabled || busy} aria-busy={busy}
      aria-expanded={open} aria-controls={open ? menuId : undefined} aria-haspopup="dialog"
      onClick={() => setOpen(previous => !previous)}>
      {busy ? 'Generando PDF…' : 'Exportar PDF'}<ChevronDown size={16} aria-hidden="true" />
    </button>
    {open && <div className="omx-pdf-menu" id={menuId} role="dialog" aria-label="Opciones de exportación PDF"
      onKeyDown={event => { if (event.key === 'Escape') { setOpen(false); root.current?.querySelector<HTMLButtonElement>('.omx-pdf-trigger')?.focus(); } }}>
      <label><input type="checkbox" checked={withCharts} onChange={event => setWithCharts(event.target.checked)} />Agregar gráficas</label>
      <p>{withCharts ? 'La tabla y las gráficas de esta vista.' : 'Solo la tabla de detalle de esta vista.'}</p>
      <button type="button" className="omx-pdf-download" disabled={disabled || busy}
        onClick={() => { setOpen(false); onExport(withCharts); }}>Descargar PDF</button>
    </div>}
  </div>;
}
