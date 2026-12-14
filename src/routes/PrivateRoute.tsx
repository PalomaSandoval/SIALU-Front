import React from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider.tsx';
import { canRead, isAdminPath, isAdministrator } from '../auth/roles.ts';

export default function PrivateRoute() {
  const { pathname } = useLocation();
  const { session, loading, error } = useAuth();
  if (loading) return null;
  if (!session) return <Navigate to="/login" replace />;
  // Administración de catálogos: solo ADMINISTRADOR. Todo lo demás: ADMINISTRADOR o CONSULTA con USUARIO_LECTURA.
  if (isAdminPath(pathname) ? !isAdministrator(session) : !canRead(session)) return <p role="alert">No tienes permisos para acceder a esta sección.</p>;
  return <>{error && <p role="alert">{error}</p>}<Outlet /></>;
}

