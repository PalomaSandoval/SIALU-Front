import { severities, threatFilterLabel } from '../types.ts';

/** Filters that arrive from other pages (zona, firewall, severidad…); shown only when at least one is present. */
export default function AppliedFilters({ params, onClear }: { params: URLSearchParams; onClear: () => void }) {
  if (!(params.has('zona') || params.has('serial') || params.has('fuente_id') || params.has('tipo') || params.has('severidad') || params.has('subtipo') || params.has('amenaza'))) return null;
  return <p>Filtros aplicados: {params.has('tipo') && <>tipo <strong>{params.get('tipo')}</strong> · </>}{params.has('severidad') && <>severidad <strong>{severities[params.get('severidad')!] ?? params.get('severidad')}</strong> · </>}{params.has('subtipo') && <>subtipo <strong>{params.get('subtipo') || 'sin subtipo'}</strong> · </>}{params.has('amenaza') && <>amenaza <strong>{threatFilterLabel(params.get('amenaza')!)}</strong> · </>}{params.has('zona') && <>zona <strong>{params.get('zona')}</strong> · </>}{params.has('serial') && <>firewall <strong>{params.get('serial')}</strong> · </>}{params.has('fuente_id') && <>fuente #{params.get('fuente_id')}</>}. La zona puede aparecer como origen o destino. <button onClick={onClear}>Quitar filtros</button></p>;
}
