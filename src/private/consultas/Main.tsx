import { useEffect, useState } from 'react';
import type { SubmitEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { request } from '../../services/api.ts';
import AppliedFilters from './components/AppliedFilters.tsx';
import EventsSearchForm from './components/EventsSearchForm.tsx';
import EventsTable from './components/EventsTable.tsx';
import EventsPagination from './components/EventsPagination.tsx';
import AppliedRange from './components/AppliedRange.tsx';
import type { Result } from './types.ts';
import '../../styles/catalog-admin.css';
export default function EventQueriesMain() {
  const [params, setParams] = useSearchParams();
  const query = params.toString();
  const [result, setResult] = useState<Result | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController(); setLoading(true); setError('');
    request<Result>(`/consultas/eventos?${query}`, { signal: controller.signal })
      .then(data => { if (!controller.signal.aborted) setResult(data); })
      .catch(e => { if (!controller.signal.aborted) setError(e instanceof Error ? e.message : 'No se pudieron consultar los eventos.'); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [query, revision]);
  function filter(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault(); const data = new FormData(event.currentTarget); const next = new URLSearchParams(params);
    ['ip', 'desde', 'hasta'].forEach(key => { const value = String(data.get(key) || ''); if (value) next.set(key, value); else next.delete(key); });
    next.delete('page'); setParams(next);
  }
  function navigate(page: number) { const next = new URLSearchParams(params); next.set('page', String(page)); setParams(next); }
  return <section className="network-admin"><header><h1>Consulta de eventos</h1></header>
    <AppliedFilters params={params} onClear={() => setParams({})} />
    <EventsSearchForm key={query} params={params} loading={loading} onSubmit={filter} />
    {error && <div role="alert"><p>{error}</p><button onClick={() => setRevision(value => value + 1)}>Reintentar</button></div>}
    {loading ? <p role="status">Consultando eventos…</p> : !error && result && <>{!result.data.length ? <p>No hay eventos que coincidan con los filtros.</p> : <EventsTable rows={result.data} />}<AppliedRange range={result.rango} /><EventsPagination result={result} onNavigate={navigate} /></>}
  </section>;
}
