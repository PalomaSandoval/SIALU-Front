import type { SubmitEvent } from 'react';

export default function EventsSearchForm({ params, loading, onSubmit }: { params: URLSearchParams; loading: boolean; onSubmit: (event: SubmitEvent<HTMLFormElement>) => void }) {
  return <form className="network-toolbar" onSubmit={onSubmit}><label>IP de origen o destino<input name="ip" defaultValue={params.get('ip') ?? ''} placeholder="IP exacta" /></label><label>Desde (UTC)<input type="date" name="desde" min="2000-01-01" defaultValue={params.get('desde') ?? ''} /></label><label>Hasta (UTC)<input type="date" name="hasta" min="2000-01-01" defaultValue={params.get('hasta') ?? ''} /></label><button disabled={loading}>Buscar</button><p>Sin fechas se consultan los últimos 366 días hasta hoy; con solo «Desde» se consultan hasta 366 días a partir de esa fecha. Fechas entre 2000-01-01 y mañana (UTC).</p></form>;
}
