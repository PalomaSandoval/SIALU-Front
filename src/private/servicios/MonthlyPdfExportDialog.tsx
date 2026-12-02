import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { FileDown, LoaderCircle, X } from 'lucide-react';
import { theme } from '../../theme/theme.ts';
import type { Report } from './OrionMonthlyAvailability.tsx';
import { areaName, groupName } from './monthlyExplorer.ts';
import { changeSelection, exportOptions, initialSelection, labelKey, missingChoice, nodeName, pdfFilename, pdfQuery, SCOPE_TYPES, selectionSummary } from './monthlyPdfExport.ts';
import type { Selection } from './monthlyPdfExport.ts';
import './monthly-pdf-export.css';

const BASE = '/monitoreo/disponibilidad/reporte-mensual';

type Props = {
  report: Report;
  onClose: () => void;
  /** The month's report changed (409): the page should reload it. */
  onStale?: () => void;
};

/** «Exportar PDF»: choose the whole month, an area, a group or a node, then download that PDF from the API. */
export function MonthlyPdfExportDialog({ report, onClose, onStale }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const pending = useRef<AbortController | null>(null);
  const titleId = useId();
  const summaryId = useId();
  const [selection, setSelection] = useState<Selection>(initialSelection);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => { pending.current?.abort(); if (element?.open) element.close(); };
  }, []);

  const options = exportOptions(report, selection);
  const exportable = !!report.calculo?.integridad_verificada;
  const missing = missingChoice(report, selection);
  const summary = selectionSummary(report, selection);
  const needs = (level: 'area' | 'grupo' | 'nodo') => SCOPE_TYPES.findIndex(s => s.type === selection.type) >= SCOPE_TYPES.findIndex(s => s.type === level);
  const update = (change: Partial<Selection>) => { setError(''); setSelection(current => changeSelection(current, change)); };

  function close() {
    pending.current?.abort();
    onClose();
  }

  async function download() {
    // The ref (not only the state) blocks a second request fired before React re-renders the disabled button.
    if (pending.current || !exportable || missing || !report.calculo) return;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setError('');
    try {
      const response = await fetch(`/api/v1${BASE}/meses/${report.mes}/pdf?${pdfQuery(report, selection)}`, {
        credentials: 'same-origin', headers: { Accept: 'application/pdf' }, signal: controller.signal,
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        if (response.status === 409) onStale?.();
        throw new Error(body.message || (response.status === 401 || response.status === 419
          ? 'Tu sesión de SIALU expiró. Vuelve a iniciar sesión.' : `Error HTTP ${response.status}`));
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = pdfFilename(report, selection, response.headers.get('Content-Disposition'));
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      pending.current = null;
      onClose();
    } catch (reason) {
      if (controller.signal.aborted) return;
      setError(reason instanceof Error ? `No se pudo generar el PDF: ${reason.message}` : 'No se pudo generar el PDF.');
    } finally {
      if (pending.current === controller) pending.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  return createPortal(<dialog ref={dialog} className="mpx-dialog" style={theme.cssVariables} aria-labelledby={titleId} aria-describedby={summaryId}
    aria-busy={busy} onCancel={event => { event.preventDefault(); close(); }}>
    <form method="dialog" onSubmit={event => { event.preventDefault(); void download(); }}>
      <header className="mpx-head">
        <h2 id={titleId}>Exportar PDF</h2>
        <button type="button" className="mpx-close" aria-label="Cerrar" onClick={close}><X size={17} aria-hidden="true" /></button>
      </header>

      <fieldset className="mpx-scopes" disabled={busy}>
        <legend>¿Qué quieres exportar?</legend>
        {SCOPE_TYPES.map(scope => <label key={scope.type} className={selection.type === scope.type ? 'is-checked' : undefined}>
          <input type="radio" name="mpx-scope" value={scope.type} checked={selection.type === scope.type}
            onChange={() => update({ type: scope.type })} />
          <span><strong>{scope.label}</strong><small>{scope.detail}</small></span>
        </label>)}
      </fieldset>

      {selection.type !== 'general' && <fieldset className="mpx-pickers" disabled={busy}>
        <legend className="mpx-sr">Área, grupo y nodo a exportar</legend>
        <label>Área<select value={options.area ? selection.area : ''} onChange={e => update({ area: e.target.value })} required>
          <option value="">Elige un área</option>
          {options.areas.map(s => <option key={s.orden} value={labelKey(s.area)}>{areaName(s.area)}</option>)}
        </select></label>
        {needs('grupo') && <label>Grupo<select disabled={!options.area} value={options.group ? selection.group : ''} onChange={e => update({ group: e.target.value })} required>
          <option value="">{options.area ? 'Elige un grupo' : 'Elige primero un área'}</option>
          {options.groups.map(s => <option key={s.orden} value={labelKey(s.grupo)}>{groupName(s.grupo)}</option>)}
        </select></label>}
        {needs('nodo') && <label>Nodo<select disabled={!options.group} value={options.node ? selection.node : ''} onChange={e => update({ node: e.target.value })} required>
          <option value="">{options.group ? 'Elige un nodo' : 'Elige primero un grupo'}</option>
          {options.nodes.map(n => <option key={n.node_id} value={n.node_id}>{nodeName(n)}</option>)}
        </select></label>}
      </fieldset>}

      <label className="mpx-charts">
        <input type="checkbox" checked={!!selection.charts} disabled={busy} onChange={e => update({ charts: e.target.checked })} />
        <span>Incluir gráficas</span>
        <small>{selection.type === 'general' ? 'Líneas por área y barras de los grupos de cada área' : 'Líneas de disponibilidad diaria de la selección'}</small>
      </label>

      <div className="mpx-summary" id={summaryId} aria-live="polite">
        <span>Se exportará</span>
        <strong>{summary}</strong>
        {!exportable ? <small className="is-warning">{report.calculo ? 'El cálculo guardado no coincide con su huella; no se puede exportar.' : 'Este mes todavía no tiene un cálculo exportable.'}</small>
          : missing && <small className="is-warning">{missing}</small>}
      </div>

      {error && <p role="alert" className="mpx-error">{error}</p>}

      <div className="mpx-actions">
        <button type="button" className="mpx-cancel" onClick={close}>Cancelar</button>
        <button type="submit" className="mpx-download" disabled={busy || !exportable || !!missing}>
          {busy ? <><LoaderCircle size={16} className="mpx-spin" aria-hidden="true" />Generando PDF…</> : <><FileDown size={16} aria-hidden="true" />Descargar PDF</>}
        </button>
      </div>
    </form>
  </dialog>, document.body);
}
