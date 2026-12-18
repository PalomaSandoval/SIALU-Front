import type { Result } from '../types.ts';

export default function EventsPagination({ result, onNavigate }: { result: Result; onNavigate: (page: number) => void }) {
  const last = Math.min(result.last_page, result.max_page);
  return <div className="network-toolbar"><button disabled={result.page <= 1} onClick={() => onNavigate(result.page - 1)}>Anterior</button><span>{result.total} eventos · Página {result.page} de {result.last_page}</span><button disabled={result.page >= last} onClick={() => onNavigate(result.page + 1)}>Siguiente</button>{result.last_page > result.max_page && <small>Solo se recorren las primeras {result.max_page} páginas: acota el rango de fechas o agrega filtros.</small>}</div>;
}
