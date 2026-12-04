import { useCallback, useEffect, useRef, useState } from 'react';
import type { Report } from '../components/OrionMonthlyAvailability.tsx';
import { pdfFilename, pdfQuery } from './monthlyPdfExport.ts';
import type { Selection } from './monthlyPdfExport.ts';

const BASE = '/monitoreo/disponibilidad/reporte-mensual';

/**
 * «Exportar PDF»: downloads from the API the PDF of the given selection (the view the user is on).
 * `onStale`: the month's report changed (409) and the page should reload it.
 */
export function useMonthlyPdfExport(onStale?: () => void) {
  const pending = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => () => pending.current?.abort(), []);

  const exportPdf = useCallback(async (report: Report, selection: Selection, withCharts: boolean) => {
    // The ref (not only the state) blocks a second request fired before React re-renders the disabled button.
    if (pending.current || !report.calculo?.integridad_verificada) return;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setError('');
    try {
      const response = await fetch(`/api/v1${BASE}/meses/${report.mes}/pdf?${pdfQuery(report, selection, withCharts)}`, {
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
      link.download = pdfFilename(report);
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (reason) {
      if (controller.signal.aborted) return;
      setError(reason instanceof Error ? `No se pudo generar el PDF: ${reason.message}` : 'No se pudo generar el PDF.');
    } finally {
      if (pending.current === controller) pending.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }, [onStale]);

  return { busy, error, exportPdf };
}
