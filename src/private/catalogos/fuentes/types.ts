export interface Fuente {
  id: number; nombre: string; fabricante: string; origen: string; metodo: string;
  zona: string; icono_url?: string | null;
}
export const blank: Omit<Fuente, 'id'> = { nombre: '', fabricante: '', origen: '', metodo: 'API', zona: 'UTC' };
