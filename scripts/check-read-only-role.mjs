import assert from 'node:assert/strict';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { createServer } from 'vite';

// Rol de consulta en la interfaz: menús, rutas protegidas y enlaces. Sin API ni base de datos (los efectos no corren en SSR).
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
try {
  const roles = await server.ssrLoadModule('/src/auth/roles.ts');
  const { AuthContext } = await server.ssrLoadModule('/src/auth/AuthProvider.tsx');
  const { default: Sidebar } = await server.ssrLoadModule('/src/private/sidebar/Main.tsx');
  const { default: Navbar } = await server.ssrLoadModule('/src/private/navbar/Main.tsx');
  const { default: PrivateRoute } = await server.ssrLoadModule('/src/routes/PrivateRoute.tsx');
  const { menuPages } = await server.ssrLoadModule('/src/private/sidebar/menu.ts');

  const session = (TipoUsuario, permissions = []) => ({ data: { IdUsuario: 1, IdTipoUsuario: 1, TipoUsuario, uid: 'prueba', cn: 'Prueba', sn: '', givenName: '', employeeNumber: '', mail: '' }, permissions });
  const admin = session('ADMINISTRADOR', ['USUARIO_LDAP_CONSULTAR']);
  const reader = session('LECTURA', ['USUARIO_LECTURA']);
  const readerDbKey = session(' lectura ', ['Usuario_Lectura']);
  const previousSession = session('CONSULTA', ['USUARIO_LECTURA']);
  const readerWithoutPermission = session('LECTURA', []);
  const legacy = ['SERVICIO', 'SOPORTE'].map(role => session(role, ['USUARIO_LECTURA']));

  // --- Reglas.
  assert.equal(roles.isAdministrator(admin), true);
  assert.equal(roles.canRead(admin), true);
  assert.equal(roles.isAdministrator(reader), false);
  assert.equal(roles.canRead(reader), true);
  assert.equal(roles.canRead(readerDbKey), true, 'la clave de BD Usuario_Lectura se acepta sin distinguir mayúsculas');
  assert.equal(roles.canRead(previousSession), true, 'las sesiones previas con CONSULTA conservan acceso de lectura');
  assert.equal(roles.canRead(readerWithoutPermission), false);
  for (const old of legacy) {
    assert.equal(roles.canRead(old), false);
    assert.equal(roles.isAdministrator(old), false);
  }
  assert.equal(roles.isAdminPath('/catalogos/fuentes'), true);
  assert.equal(roles.isAdminPath('/consultas/eventos'), false);

  const wrap = (value, path, child) => h(AuthContext.Provider, { value: { session: value, loading: false, error: '', async login() {}, async logout() {} } },
    h(MemoryRouter, { initialEntries: [path] }, child));
  const adminPages = menuPages().filter(page => roles.isAdminPath(page.path));
  assert.ok(adminPages.length >= 9);

  // --- Barra lateral: LECTURA no ve Administración; sí Dashboard y Consultas.
  const sidebar = value => renderToStaticMarkup(wrap(value, '/', h(Sidebar, { open: true, mobile: false, onToggle() {}, onNavigate() {} })));
  const adminSidebar = sidebar(admin);
  assert.match(adminSidebar, /Administración de catálogos/);
  for (const page of adminPages) assert.match(adminSidebar, new RegExp(`href="${page.path}"`));
  const readerSidebar = sidebar(reader);
  assert.doesNotMatch(readerSidebar, /Administración/);
  assert.doesNotMatch(readerSidebar, /\/catalogos\//);
  for (const label of ['Roles de usuario', 'Permisos de acceso', 'Usuarios del sistema', 'Fuentes de datos']) assert.doesNotMatch(readerSidebar, new RegExp(label));
  assert.match(readerSidebar, /href="\/"/);
  assert.match(readerSidebar, /href="\/consultas\/eventos"/);
  const noAccessSidebar = sidebar(readerWithoutPermission);
  assert.doesNotMatch(noAccessSidebar, /Administración|\/consultas\/eventos/);

  // --- Barra superior: el buscador de páginas no ofrece catálogos a LECTURA.
  const navbar = renderToStaticMarkup(wrap(reader, '/', h(Navbar, { onToggle() {}, expanded: true })));
  assert.doesNotMatch(navbar, /catalogos/);

  // --- Rutas protegidas: LECTURA entra a consultas y no a catálogos; los roles antiguos no entran a nada.
  const visit = (value, path) => renderToStaticMarkup(wrap(value, path, h(Routes, null,
    h(Route, { element: h(PrivateRoute) }, h(Route, { path: '*', element: h('main', null, 'CONTENIDO') })))));
  const denied = /No tienes permisos para acceder a esta sección/;
  for (const path of ['/', '/consultas/eventos', '/monitoreo/amenazas', '/servicios/orion/reporte-mensual']) {
    assert.match(visit(reader, path), /CONTENIDO/, `LECTURA debe ver ${path}`);
    assert.match(visit(admin, path), /CONTENIDO/);
    assert.match(visit(readerWithoutPermission, path), denied);
    for (const old of legacy) assert.match(visit(old, path), denied);
  }
  for (const page of [...adminPages, { path: '/catalogos/severidad' }, { path: '/catalogos/campus' }]) {
    const html = visit(reader, page.path);
    assert.match(html, denied, `LECTURA no debe ver ${page.path}`);
    assert.doesNotMatch(html, /CONTENIDO/);
    assert.match(visit(admin, page.path), /CONTENIDO/);
  }
  console.log('check-read-only-role: OK');
} finally {
  await server.close();
}
