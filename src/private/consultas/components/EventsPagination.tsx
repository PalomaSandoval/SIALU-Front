import type { Result } from '../types.ts';

export default function EventsPagination({ result, onNavigate }: { result: Result; onNavigate: (page: number) => void }) {
  return <div className="network-toolbar"><button disabled={result.page <= 1} onClick={() => onNavigate(result.page - 1)}>Anterior</button><span>{result.total} eventos · Página {result.page} de {result.last_page}</span><button disabled={result.page >= result.last_page} onClick={() => onNavigate(result.page + 1)}>Siguiente</button></div>;
}
