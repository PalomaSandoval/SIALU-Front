import type { SessionResponse } from '../types/api.ts';

/**
 * Roles vigentes (catcTiposUsuarios.Descripcion). La API es la que autoriza; esto solo decide qué se muestra.
 * - ADMINISTRADOR: todo, incluida la administración de catálogos.
 * - LECTURA: solo lectura de monitoreo, reportes y eventos, con el permiso USUARIO_LECTURA vigente.
 */
export const ADMINISTRATOR = 'ADMINISTRADOR';
export const READ_ONLY = 'LECTURA';
export const READ_PERMISSION = 'USUARIO_LECTURA';

const roleOf = (session: SessionResponse | null | undefined) => {
  const role = session?.data.TipoUsuario?.trim().toUpperCase() ?? '';
  return role === 'CONSULTA' ? READ_ONLY : role;
};

export const isAdministrator = (session: SessionResponse | null | undefined) => roleOf(session) === ADMINISTRATOR;

/** Puede consultar información operativa (dashboard, servicios, eventos). */
export function canRead(session: SessionResponse | null | undefined): boolean {
  if (isAdministrator(session)) return true;
  return roleOf(session) === READ_ONLY
    && (session?.permissions ?? []).some(permission => permission.trim().toUpperCase() === READ_PERMISSION);
}

/** Rutas de administración: solo ADMINISTRADOR (catálogos, usuarios, roles y permisos). */
export const isAdminPath = (path: string) => path === '/catalogos' || path.startsWith('/catalogos/');
