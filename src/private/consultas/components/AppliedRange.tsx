import type { AppliedRange as Range } from '../types.ts';

const origins: Record<Range['origen'], string> = {
  solicitado: 'rango solicitado',
  completado: 'rango completado por el servidor a partir de la fecha indicada',
  por_defecto: 'sin fechas: últimos días hasta hoy',
};

/** The UTC range the API actually applied (it may complete a missing date or use the default range). */
export default function AppliedRange({ range }: { range: Range }) {
  return <p role="status">Rango consultado (UTC): <strong>{range.desde}</strong> a <strong>{range.hasta}</strong> · {origins[range.origen]}. Máximo {range.max_dias} días por consulta.</p>;
}
