import type { SubmitEvent } from 'react';

export default function EventsSearchForm({ params, loading, onSubmit }: { params: URLSearchParams; loading: boolean; onSubmit: (event: SubmitEvent<HTMLFormElement>) => void }) {
  return <form className="network-toolbar" onSubmit={onSubmit}><label>IP de origen o destino<input name="ip" defaultValue={params.get('ip') ?? ''} placeholder="IP exacta" /></label><label>Desde (UTC)<input type="date" name="desde" defaultValue={params.get('desde') ?? ''} /></label><label>Hasta (UTC)<input type="date" name="hasta" defaultValue={params.get('hasta') ?? ''} /></label><button disabled={loading}>Buscar</button><p>Sin fechas se consultan los últimos 366 días. El rango máximo es de 366 días.</p></form>;
}
