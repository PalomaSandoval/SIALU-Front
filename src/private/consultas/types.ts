export interface EventRow { IdEvento: string; FechaEvento: string; IPOrigen: string | null; IPDestino: string | null; Fuente: string; Serial: string; ZonaOrigen: string | null; ZonaDestino: string | null; Accion: string | null; TipoEventoOrigen: string | null; Severidad: string | null }
export const severities: Record<string, string> = { critica: 'Crítica', alta: 'Alta', media: 'Media', baja: 'Baja', informativa: 'Informativa', sin_clasificar: 'Sin clasificar' };
// Same keys as the threat view: id:<ThreatID>, nombre:<NombreAmenaza> or ninguna.
export const threatFilterLabel = (key: string) => key === 'ninguna' ? 'sin identificar' : key.startsWith('id:') ? `ID ${key.slice(3)}` : key.replace(/^nombre:/, '');
export interface AppliedRange { desde: string; hasta: string; origen: 'solicitado' | 'completado' | 'por_defecto'; max_dias: number }
export interface Result { data: EventRow[]; total: number; page: number; last_page: number; max_page: number; rango: AppliedRange }
