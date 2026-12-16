import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

// Render the Circuitos Orion admin components with API-shaped data; no API or database calls.
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
try {
  const { groupContacts, circuitSearchText, switchLabel, nodeOwners, mediumError, contactErrors, contactPayloadMedia, removedMedia, phoneDigits, valueForType,
    circuitDeletionText, NO_VALUE, areaOptions, groupOptions, nodesIn, circuitPlace, withArea, withGroup } = await server.ssrLoadModule('/src/private/catalogos/circuitos/types.ts');
  const { filterNodes, nodeOptionLabel } = await server.ssrLoadModule('/src/private/catalogos/circuitos/components/NodeCombobox.tsx');
  const { default: CircuitsList } = await server.ssrLoadModule('/src/private/catalogos/circuitos/components/CircuitsList.tsx');
  const { default: ContactsSection } = await server.ssrLoadModule('/src/private/catalogos/circuitos/components/ContactsSection.tsx');
  const { CircuitForm, ContactForm } = await server.ssrLoadModule('/src/private/catalogos/circuitos/components/Forms.tsx');
  const { menuPages } = await server.ssrLoadModule('/src/private/sidebar/menu.ts');
  const render = (Component, props) => renderToStaticMarkup(createElement(Component, props));
  const noop = () => {};
  const asyncNoop = async () => {};

  // Navigation: «Circuitos Orion» lives in Administración and has a real page registered.
  const page = menuPages().find(item => item.path === '/catalogos/circuitos-bestel');
  assert.deepEqual(page, { path: '/catalogos/circuitos-bestel', title: 'Circuitos Bestel', section: 'Administración' });
  const routes = await readFile(new URL('../src/routes/AppRoutes.tsx', import.meta.url), 'utf8');
  assert.match(routes, /'\/catalogos\/circuitos-bestel': <OrionCircuitsMain \/>/);

  const contacts = [
    { id: 1, proveedor_id: 1, proveedor: 'Bestel', nombre: 'Atención BESTEL', tipo: 'TELEFONO', valor: '55 4000 2000', vigente: true },
    { id: 7, proveedor_id: 1, proveedor: 'Bestel', nombre: 'Abraham Silva', tipo: 'CORREO', valor: 'asilvar@example.com', vigente: true },
    { id: 2, proveedor_id: 1, proveedor: 'Bestel', nombre: 'Abraham Silva ', tipo: 'TELEFONO', valor: '55 4192 4141', vigente: true },
    { id: 9, proveedor_id: 1, proveedor: 'Bestel', nombre: 'Abraham Silva', tipo: 'TELEFONO', valor: '55 0000 0000', vigente: false },
    { id: 6, proveedor_id: 1, proveedor: 'Bestel', nombre: 'Rommel Cantu', tipo: 'TELEFONO', valor: '664 3744 833', vigente: true },
  ];
  // Grouping: one group per contact name in API order (its escalation order, not shown), phones first, every medium its own row.
  assert.ok(contacts.every(item => !('orden' in item)));
  const grouped = groupContacts(contacts);
  assert.equal(grouped.length, 1);
  assert.deepEqual(grouped[0].grupos.map(group => [group.nombre, group.medios.map(item => item.id)]),
    [['Atención BESTEL', [1]], ['Abraham Silva', [2, 9, 7]], ['Rommel Cantu', [6]]]);

  assert.deepEqual(grouped[0].grupos.map(group => group.vigente), [true, true, true]);
  assert.equal(groupContacts([{ ...contacts[0], vigente: false }])[0].grupos[0].vigente, false);

  // Value rules: phone digits only (7–15), stored phones kept unchanged, e-mail format checked.
  const medium = (changes) => ({ key: 'k', id: null, tipo: 'TELEFONO', valor: '', original: null, ...changes });
  assert.equal(phoneDigits('(614) 123-45 67 ext 9'), '61412345679');
  assert.equal(phoneDigits('1234567890123456789'), '123456789012345');
  assert.equal(mediumError(medium({ valor: '6141234567' })), '');
  assert.match(mediumError(medium({ valor: '614 123 4567' })), /solo admite números/);
  assert.match(mediumError(medium({ valor: '123' })), /solo admite números/);
  assert.equal(mediumError(medium({ id: 1, valor: '55 4000 2000', original: { tipo: 'TELEFONO', valor: '55 4000 2000' } })), '');
  assert.match(mediumError(medium({ id: 1, valor: '55 4000 2001', original: { tipo: 'TELEFONO', valor: '55 4000 2000' } })), /solo admite números/);
  assert.equal(mediumError(medium({ tipo: 'CORREO', valor: 'noc@bestel.com.mx' })), '');
  for (const bad of ['noc', 'noc@', 'noc@bestel', 'no c@bestel.com', '@bestel.com']) assert.match(mediumError(medium({ tipo: 'CORREO', valor: bad })), /correo electrónico válido/, bad);
  const storedMail = medium({ id: 7, tipo: 'CORREO', valor: 'a@b.mx', original: { tipo: 'CORREO', valor: 'a@b.mx' } });
  assert.equal(valueForType(storedMail, 'TELEFONO'), '');
  assert.equal(valueForType(storedMail, 'CORREO'), 'a@b.mx');

  // Whole contact: blank new rows are ignored, at least one medium, no repeated values; payload sends digits-only phones.
  const legacyRow = medium({ key: 'a', id: 2, valor: '55 4192 4141', original: { tipo: 'TELEFONO', valor: '55 4192 4141' } });
  const contactDraft = (changes) => ({ id: 2, proveedor_id: 1, nombre: 'Abraham Silva', medios: [legacyRow], stored: [contacts[2], contacts[1]], ...changes });
  assert.deepEqual(contactErrors(contactDraft({ medios: [legacyRow, medium({ key: 'b', tipo: 'CORREO' })] })), { summary: '', rows: {} });
  assert.match(contactErrors(contactDraft({ medios: [medium({ key: 'b' })] })).summary, /al menos un teléfono o correo/);
  assert.match(contactErrors(contactDraft({ nombre: ' ' })).summary, /nombre del contacto/);
  assert.match(contactErrors(contactDraft({ id: null, proveedor_id: null })).summary, /proveedor/);
  const repeated = contactErrors(contactDraft({ medios: [medium({ key: 'b', valor: '5541924141' }), medium({ key: 'c', valor: '5541924141' })] }));
  assert.deepEqual(repeated.rows, { c: 'Este valor está repetido en el contacto.' });
  assert.deepEqual(contactErrors(contactDraft({ medios: [medium({ key: 'b', tipo: 'CORREO', valor: 'x' })] })).rows.b, 'Escribe un correo electrónico válido, por ejemplo nombre@dominio.com.');
  assert.deepEqual(contactPayloadMedia(contactDraft({ medios: [legacyRow, medium({ key: 'b', valor: '614-123-4567' }), medium({ key: 'c', tipo: 'CORREO' })] })),
    [{ id: 2, tipo: 'TELEFONO', valor: '55 4192 4141' }, { tipo: 'TELEFONO', valor: '6141234567' }]);
  assert.deepEqual(removedMedia(contactDraft({})).map(item => item.id), [7]);

  const circuits = [
    { id: 6, proveedor_id: 1, proveedor: 'Bestel', proveedor_vigente: true, cid: '26002-ETH-002', switch: 'chamizal.fcpys.uach.mx', enlace: 'Juárez', capacidad_mbps: 150, vigente: true,
      nodos: [{ id: 1, circuito_id: 6, node_id: 159, vigente: true }] },
    { id: 19, proveedor_id: 1, proveedor: 'Bestel', proveedor_vigente: true, cid: '26002-ETH-005', switch: 'switch-delicias', enlace: 'Delicias', capacidad_mbps: 150, vigente: false,
      nodos: [{ id: 2, circuito_id: 19, node_id: 56, vigente: true }, { id: 5, circuito_id: 19, node_id: 57, vigente: false }] },
  ];
  assert.match(circuitSearchText(circuits[0]), /26002-ETH-002.*Juárez.*NodeID 159/);
  assert.equal(switchLabel(159, { 159: 'chamizal.fcpys.uach.mx' }), 'chamizal.fcpys.uach.mx');
  assert.equal(switchLabel(57, {}), 'Nombre no disponible (Node ID 57)');

  // List: the main view shows only active circuits (edit, deactivate, delete); a deactivated one is under «Inactivos»,
  // where it can be reactivated or deleted. There is no «Todos» tab.
  const listProps = { items: circuits, nodeNames: { 159: 'chamizal.fcpys.uach.mx' }, loading: false, busy: false, error: '', onRetry: noop,
    onEdit: noop, onDeactivate: asyncNoop, onReactivate: asyncNoop, onDelete: asyncNoop };
  const list = render(CircuitsList, listProps);
  assert.match(list, /<h2[^>]*>Juárez<\/h2>/);
  assert.doesNotMatch(list, /<h2[^>]*>Delicias<\/h2>/, 'a deactivated circuit is not in the main list');
  assert.match(list, /<dt>CID<\/dt><dd>26002-ETH-002<\/dd>/);
  assert.match(list, /chamizal.fcpys.uach.mx · Node ID 159/);
  assert.match(list, /Switch \(Orion\)/);
  assert.match(list, /150 Mbps/);
  assert.match(list, /aria-pressed="true"[^>]*>Vigentes <span>1/);
  assert.match(list, /aria-pressed="false"[^>]*>Inactivos <span>1/);
  assert.doesNotMatch(list, />Todos <span>/);
  assert.equal((list.match(/aria-label="Editar circuito"/g) ?? []).length, 1);
  assert.equal((list.match(/aria-label="Desactivar circuito"/g) ?? []).length, 1);
  assert.match(list, /class="catalog-icon-button danger"[^>]*aria-label="Eliminar permanentemente: Juárez"/);
  assert.doesNotMatch(list, /aria-label="Activar circuito"/);
  assert.doesNotMatch(list, /Editar asociación del NodeID 159|Desactivar asociación del NodeID 159/);
  const inactiveList = render(CircuitsList, { ...listProps, initialStatus: 'inactive' });
  assert.match(inactiveList, /<h2[^>]*>Delicias<\/h2>/);
  assert.doesNotMatch(inactiveList, /<h2[^>]*>Juárez<\/h2>/);
  assert.match(inactiveList, /aria-pressed="true"[^>]*>Inactivos <span>1/);
  assert.match(inactiveList, /aria-label="Eliminar permanentemente: Delicias"/, 'an inactive circuit can be deleted');
  assert.match(inactiveList, /aria-label="Reactivar circuito"/, 'an inactive circuit can be reactivated');
  assert.doesNotMatch(inactiveList, /aria-label="(Editar|Desactivar|Activar) circuito"/);
  assert.match(inactiveList, /Asociación inactiva/);
  // Once deleted (gone from the API data) it is not under «Inactivos» either.
  const afterDelete = render(CircuitsList, { ...listProps, items: [circuits[0]], initialStatus: 'inactive' });
  assert.match(afterDelete, /Inactivos <span>0/);
  assert.doesNotMatch(afterDelete, /Delicias/);
  // Confirmation: says it cannot be undone and what is (and is not) deleted.
  const activeText = circuitDeletionText(circuits[0]);
  assert.match(activeText, /^Esta acción no se puede deshacer\./);
  assert.match(activeText, /CID 26002-ETH-002 \(Enlace Juárez\) de Bestel y su asociación con el Node ID 159\./);
  assert.match(activeText, /Bestel y sus contactos se conservan\./);
  assert.match(circuitDeletionText(circuits[1]), /\(inactivo\) de Bestel y sus 2 asociaciones con nodos de Orion \(Node ID 56, 57\)/);
  assert.match(circuitDeletionText({ ...circuits[0], nodos: [] }), /Se borrará de la base .* \(no tiene asociaciones con nodos de Orion\)\./);

  // Contacts: grouped actions for editing and changing status; no provider deactivation offered.
  const section = render(ContactsSection, { items: [...contacts, { id: 10, proveedor_id: 1, proveedor: 'Bestel', nombre: 'Baja', tipo: 'CORREO', valor: 'baja@example.com', vigente: false }],
    loading: false, busy: false, onAdd: noop, onEdit: noop, onDeactivate: asyncNoop, onReactivate: asyncNoop });
  assert.match(section, /<h3>Bestel<\/h3>/);
  assert.equal((section.match(/class="oc-group"/g) ?? []).length, 3);
  assert.equal((section.match(/class="oc-group inactive"/g) ?? []).length, 1);
  assert.match(section, />Agregar contacto<\/button>/);
  // One edit and one deactivate per active contact; none per phone or e-mail; no "+" on cards.
  assert.equal((section.match(/aria-label="Editar contacto /g) ?? []).length, 3);
  assert.equal((section.match(/aria-label="Desactivar contacto /g) ?? []).length, 3);
  assert.equal((section.match(/aria-label="Reactivar contacto /g) ?? []).length, 1);
  assert.match(section, /aria-label="Reactivar contacto Baja"/);
  assert.match(section, /aria-label="Editar contacto Abraham Silva"/);
  assert.match(section, /aria-label="Desactivar contacto Abraham Silva"/);
  assert.doesNotMatch(section, /Editar teléfono|Editar correo|Desactivar teléfono|Desactivar correo|Agregar teléfono o correo a/);
  assert.match(section, /Vigentes <span>3/);
  assert.match(section, /Inactivos <span>1/);
  // An active contact shows only its active media; the inactive one shows its own.
  assert.doesNotMatch(section, /55 0000 0000/);
  assert.match(section, /baja@example.com/);
  assert.doesNotMatch(section, /Desactivar proveedor|Desactivar Bestel/i);
  assert.doesNotMatch(section, /prioridad|escalamiento|oc-order/i);

  // Node combobox: search by NodeID or by name (accents and case ignored).
  const wan = { area: 'CERT', grupo: 'WAN' };
  const orionNodes = [
    { node_id: 159, nombre: 'chamizal.fcpys.uach.mx', ...wan }, { node_id: 91, nombre: 'Sw_Faciatec_Cuauhtémoc', ...wan },
    { node_id: 56, nombre: 'Sw_FCA_Delicias_L3', ...wan }, { node_id: 55, nombre: 'Sw_FEI', ...wan }, { node_id: 171, nombre: 'Sw_Interno_Cuauhtémoc', ...wan },
  ];
  assert.deepEqual(filterNodes(orionNodes, '55').map(node => node.node_id), [55]);
  assert.deepEqual(filterNodes(orionNodes, '5').map(node => node.node_id), [56, 55, 159]);
  assert.deepEqual(filterNodes(orionNodes, 'NodeID 171').map(node => node.node_id), [171]);
  assert.deepEqual(filterNodes(orionNodes, 'cuauhtemoc').map(node => node.node_id), [91, 171]);
  assert.deepEqual(filterNodes(orionNodes, 'sw_fca').map(node => node.node_id), [56]);
  assert.deepEqual(filterNodes(orionNodes, 'no-existe'), []);
  assert.equal(filterNodes(orionNodes, '').length, 5);
  assert.equal(nodeOptionLabel(orionNodes[3]), 'Sw_FEI · NodeID 55');
  const vigenteOwner = [{ ...circuits[0] }, { ...circuits[1], vigente: true }];

  // Area → group → node: every area and group the API returns, nodes without one grouped under «Sin área» / «Sin grupo».
  const allNodes = [...orionNodes,
    { node_id: 23, nombre: 'Sw_Rectoria', area: 'CERT', grupo: 'MAN' }, { node_id: 3, nombre: 'dns.uach.mx', area: 'CERT-SERVERS', grupo: 'WAN' },
    { node_id: 900, nombre: 'Sw_Otra_Area', area: 'OTRA', grupo: 'Campus 10' }, { node_id: 901, nombre: 'Sw_Otra_2', area: 'OTRA', grupo: 'Campus 2' },
    { node_id: 902, nombre: 'Sw_Sin_Area', area: null, grupo: null }];
  assert.deepEqual(areaOptions(allNodes).map(item => [item.label, item.count]), [['CERT', 6], ['CERT-SERVERS', 1], ['OTRA', 2], ['Sin área', 1]]);
  assert.equal(areaOptions(allNodes).at(-1).value, NO_VALUE);
  assert.deepEqual(groupOptions(allNodes, 'CERT').map(item => item.label), ['MAN', 'WAN']);
  assert.deepEqual(groupOptions(allNodes, 'OTRA').map(item => item.label), ['Campus 2', 'Campus 10']);
  assert.deepEqual(groupOptions(allNodes, null), []);
  assert.deepEqual(nodesIn(allNodes, 'CERT', 'MAN').map(node => node.node_id), [23]);
  assert.deepEqual(nodesIn(allNodes, NO_VALUE, NO_VALUE).map(node => node.node_id), [902]);
  assert.deepEqual(nodesIn(allNodes, 'CERT', null), [], 'no nodes until the group is chosen');
  const blank = { id: null, proveedor_id: 1, cid: '', enlace: '', capacidad_mbps: '', area: null, grupo: null, node_id: null };
  // Editing: the selected node's own area and group are shown; choosing another area drops a node that is not in it.
  const editing = { ...blank, id: 6, node_id: 23 };
  assert.deepEqual((({ area, grupo }) => [area, grupo])(circuitPlace(editing, allNodes)), ['CERT', 'MAN']);
  assert.deepEqual(withArea(editing, allNodes, 'CERT'), { ...editing, area: 'CERT', grupo: 'MAN' }, 'same area keeps node and group');
  assert.deepEqual(withArea(editing, allNodes, 'CERT-SERVERS'), { ...editing, area: 'CERT-SERVERS', grupo: 'WAN', node_id: null }, 'single group is preselected');
  assert.deepEqual(withArea(editing, allNodes, 'OTRA'), { ...editing, area: 'OTRA', grupo: null, node_id: null });
  assert.deepEqual(withGroup(editing, allNodes, 'WAN'), { ...editing, area: 'CERT', grupo: 'WAN', node_id: null });
  assert.deepEqual(withGroup(editing, allNodes, 'MAN'), { ...editing, area: 'CERT', grupo: 'MAN' });
  assert.deepEqual(circuitPlace(blank, allNodes), { area: null, grupo: null, node: undefined });
  assert.deepEqual([...nodeOwners(vigenteOwner, 6).keys()], [56]);
  assert.deepEqual([...nodeOwners(circuits, 6).keys()], [], 'an inactive circuit does not hold its NodeID');

  // Forms: closed renders nothing interactive; open renders labelled fields and an accessible title.
  const nodeProps = { nodes: orionNodes, nodesLoading: false, nodesError: '' };
  assert.doesNotMatch(render(CircuitForm, { draft: null, providers: [], circuits, ...nodeProps, busy: false, error: '', onChange: noop, onSave: asyncNoop }), /<form/);
  const circuitForm = render(CircuitForm, { draft: { id: 6, proveedor_id: 1, cid: '26002-ETH-002', enlace: 'Juárez', capacidad_mbps: '150', area: null, grupo: null, node_id: 159 },
    providers: [{ id: 1, nombre: 'Bestel', vigente: true }], circuits: vigenteOwner, ...nodeProps, busy: false, error: 'Ya existe otro circuito con ese CID.', onChange: noop, onSave: asyncNoop });
  assert.match(circuitForm, /aria-labelledby="[^"]+"/);
  assert.match(circuitForm, /Circuit ID \(CID\) \*<input/);
  assert.match(circuitForm, /Enlace \*<input[^>]*value="Juárez"/);
  assert.match(circuitForm, /<label for="[^"]+">Nodo de Orion \*<\/label><input[^>]*role="combobox"[^>]*aria-autocomplete="list"/);
  assert.match(circuitForm, /role="combobox"[^>]*value="chamizal.fcpys.uach.mx · NodeID 159"/);
  assert.match(circuitForm, /role="listbox"/);
  assert.match(circuitForm, /NodeID 56 · en uso por CID 26002-ETH-005/);
  assert.match(circuitForm, /Switch \(Orion\)<input readOnly="" value="chamizal.fcpys.uach.mx"/);
  assert.match(circuitForm, /<h2[^>]*>Editar circuito<\/h2>/);
  assert.match(circuitForm, /Área de Orion \*<select required=""><option value="" disabled="">Selecciona un área<\/option><option value="CERT" selected="">CERT \(5\)<\/option><\/select>/);
  assert.match(circuitForm, /Grupo de Orion \*<select required=""><option value="" disabled="">Selecciona un grupo<\/option><option value="WAN" selected="">WAN \(5\)<\/option><\/select>/);
  assert.doesNotMatch(circuitForm, /CERT \/ WAN|área CERT|grupo WAN/);
  assert.doesNotMatch(circuitForm, /Editar asociación|Desactivar asociación/);
  const noNode = render(CircuitForm, { draft: { id: 6, proveedor_id: 1, cid: '26002-ETH-002', enlace: 'Juárez', capacidad_mbps: '150', area: null, grupo: null, node_id: null },
    providers: [{ id: 1, nombre: 'Bestel', vigente: true }], circuits, ...nodeProps, busy: false, error: '', onChange: noop, onSave: asyncNoop });
  assert.match(noNode, /Switch \(Orion\)<input readOnly="" value="Elige un nodo de Orion"/);
  assert.match(circuitForm, /role="alert">Ya existe otro circuito con ese CID./);
  // Add form: provider placeholder (active providers only), area of any value, group and node disabled until chosen.
  const addProviders = [{ id: 1, nombre: 'Bestel', vigente: true }, { id: 2, nombre: 'Otro', vigente: false }];
  const addProps = { providers: addProviders, circuits: vigenteOwner, nodes: allNodes, nodesLoading: false, nodesError: '', busy: false, error: '', onChange: noop, onSave: asyncNoop };
  const addForm = render(CircuitForm, { ...addProps, draft: { ...blank, proveedor_id: null } });
  assert.match(addForm, /<h2[^>]*>Agregar circuito<\/h2>/);
  assert.match(addForm, /Proveedor \*<select required=""><option value="" disabled="" selected="">Selecciona un proveedor<\/option><option value="1">Bestel<\/option><\/select>/);
  assert.match(addForm, /<option value="CERT-SERVERS">CERT-SERVERS \(1\)<\/option><option value="OTRA">OTRA \(2\)<\/option><option value="__sin_valor__">Sin área \(1\)<\/option>/);
  assert.match(addForm, /Grupo de Orion \*<select required="" disabled=""><option value="" disabled="" selected="">Elige primero el área<\/option><\/select>/);
  assert.match(addForm, /role="combobox"[^>]*disabled=""/);
  assert.match(addForm, /Elige primero el área y el grupo./);
  assert.match(addForm, /Switch \(Orion\)<input readOnly="" value="Elige un nodo de Orion"/);
  const addChosen = render(CircuitForm, { ...addProps, draft: { ...blank, area: 'CERT', grupo: 'MAN', node_id: 23 } });
  assert.match(addChosen, /<option value="MAN" selected="">MAN \(1\)<\/option><option value="WAN">WAN \(5\)<\/option>/);
  assert.match(addChosen, /role="combobox"[^>]*value="Sw_Rectoria · NodeID 23"/);
  assert.doesNotMatch(addChosen, /role="combobox"[^>]*disabled=""/);
  assert.equal((addChosen.match(/role="option"/g) ?? []).length, 1, 'only the nodes of the chosen area and group');
  assert.match(addChosen, /Switch \(Orion\)<input readOnly="" value="Sw_Rectoria"/);
  const addInUse = render(CircuitForm, { ...addProps, draft: { ...blank, area: 'CERT', grupo: 'WAN', node_id: null } });
  assert.match(addInUse, /NodeID 159 · en uso por CID 26002-ETH-002/, 'when adding, every active circuit holds its node');
  const addLoading = render(CircuitForm, { ...addProps, nodes: [], nodesLoading: true, draft: blank });
  assert.match(addLoading, /Área de Orion \*<select required="" disabled=""><option value="" disabled="" selected="">Cargando…<\/option>/);
  // Contact form: the same form adds and edits a whole contact; each phone or e-mail is a Tipo + Valor row.
  const providers = [{ id: 1, nombre: 'Bestel', vigente: true }, { id: 2, nombre: 'Otro', vigente: false }];
  const contactProps = { providers, contacts, error: '', rowErrors: {}, onChange: noop, onSave: asyncNoop };
  const editForm = render(ContactForm, { ...contactProps, busy: true, rowErrors: { b: 'Escribe un correo electrónico válido, por ejemplo nombre@dominio.com.' },
    draft: { id: 2, proveedor_id: 1, nombre: 'Abraham Silva', stored: [contacts[2], contacts[1]], medios: [legacyRow, storedMail.key === 'k' ? { ...storedMail, key: 'b', valor: 'x' } : storedMail] } });
  assert.match(editForm, /<h2[^>]*>Editar contacto<\/h2>/);
  assert.match(editForm, /Proveedor<input readOnly="" value="Bestel"/);
  assert.match(editForm, /<legend>Teléfonos y correos<\/legend>/);
  assert.equal((editForm.match(/role="group" aria-label="Medio \d"/g) ?? []).length, 2);
  assert.match(editForm, /Tipo<select><option value="TELEFONO" selected="">Teléfono<\/option><option value="CORREO">Correo electrónico<\/option><\/select>/);
  assert.match(editForm, /Valor<input[^>]*type="tel"[^>]*inputMode="numeric"[^>]*pattern="\[0-9\]\*"[^>]*value="55 4192 4141"/);
  assert.match(editForm, /Valor<input[^>]*type="email"[^>]*inputMode="email"[^>]*aria-invalid="true"[^>]*value="x"/);
  assert.match(editForm, /class="oc-medium-hint error">Escribe un correo electrónico válido/);
  assert.match(editForm, /aria-label="Quitar teléfono 55 4192 4141"/);
  assert.match(editForm, />Agregar teléfono o correo<\/button>/);
  assert.match(editForm, /<fieldset disabled="">/);
  assert.match(editForm, /Guardando…/);
  assert.doesNotMatch(editForm, /<datalist/);
  assert.doesNotMatch(editForm, /prioridad|escalamiento|Orden/i);
  const newForm = render(ContactForm, { ...contactProps, busy: false,
    draft: { id: null, proveedor_id: null, nombre: '', stored: [], medios: [medium({ key: 'n1' }), medium({ key: 'n2', tipo: 'CORREO' })] } });
  assert.match(newForm, /<h2[^>]*>Agregar contacto<\/h2>/);
  assert.match(newForm, /Proveedor \*<select required=""[^>]*><option value="" disabled="" selected="">Selecciona un proveedor<\/option><option value="1">Bestel<\/option><\/select>/);
  assert.match(newForm, /Valor<input[^>]*type="tel"[^>]*inputMode="numeric"[^>]*maxLength="15"/);
  assert.match(newForm, /Valor<input[^>]*type="email"/);
  assert.match(newForm, /Las filas vacías no se guardan/);
  assert.doesNotMatch(newForm, /prioridad|escalamiento|Orden/i);
  const single = render(ContactForm, { ...contactProps, busy: false, draft: { id: 1, proveedor_id: 1, nombre: 'Atención BESTEL', stored: [contacts[0]], medios: [legacyRow] } });
  assert.match(single, /<button type="button" class="oc-medium-remove" disabled=""/, 'the last row cannot be removed');

  // Page: «Agregar circuito» next to the circuits heading (disabled while the first load runs, as in SSR).
  const { default: OrionCircuitsMain } = await server.ssrLoadModule('/src/private/catalogos/circuitos/Main.tsx');
  const { ConfirmationProvider } = await server.ssrLoadModule('/src/components/confirmation/ConfirmationProvider.tsx');
  const { MemoryRouter } = await import('react-router-dom');
  const pageHtml = renderToStaticMarkup(createElement(MemoryRouter, null, createElement(ConfirmationProvider, null, createElement(OrionCircuitsMain))));
  assert.match(pageHtml, /<h2 id="oc-circuits-title">Circuitos<\/h2>/);
  assert.match(pageHtml, /<button type="button" class="oc-button primary" disabled=""><svg[^>]*>.*?<\/svg>Agregar circuito<\/button>/);
  assert.doesNotMatch(pageHtml, /CERT \/ WAN|área CERT/);

  console.log('check-orion-circuits: OK');
} finally {
  await server.close();
}
