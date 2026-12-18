/**
 * Suite Financiera · Almacén en la nube.
 *
 * Proyecto de Apps Script aparte, implementado como aplicación web con «Ejecutar como: yo» y «Quién tiene acceso:
 * cualquier usuario de la organización». Guarda los archivos de las apps (Modelo contable, Intereses de Demora…) en la
 * carpeta «Suite Financiera · Almacén» del Drive de quien lo implementa, pero los permisos los decide el almacén:
 *  - cada archivo tiene un propietario (quien lo crea) y listas de editores y lectores;
 *  - en cada llamada se mira quién está conectado (Session.getActiveUser) y solo se deja ver o guardar a quien tiene permiso;
 *  - solo el propietario comparte, cambia permisos, transfiere la propiedad o elimina el archivo.
 * Guarda versiones de los últimos KEEP_DAYS días (una por sesión de trabajo y como mucho una cada SNAP_MIN minutos).
 *
 * Las apps lo abren en una ventana interior invisible (Index.html) y le hablan con postMessage: ver LEEME.md.
 */
const STORE_NAME = 'Suite Financiera · Almacén';
// Para usar una carpeta concreta (por ejemplo en una unidad compartida), pega aquí su ID. Vacío = carpeta STORE_NAME en Mi unidad.
const STORE_FOLDER_ID = '';
const KEEP_DAYS = 10;      // días de versiones que se conservan
const SNAP_MIN = 30;       // como mucho una versión cada tantos minutos dentro de la misma sesión
// Clave compartida con las apps (la misma en intereses/apps-script/Code.gs): con ella firman el «pase» que dice quién es
// el usuario cuando el almacén no lo sabe por sí mismo (cuentas de Gmail ajenas: Session.getActiveUser() viene vacío).
const STORE_SECRET = 'PEGA_AQUI_STORE_SECRET';
const TICKET_HOURS = 12;
var TK_ = '';   // pase de la llamada en curso (lo pone call)
const APPS_ = ['consolidacion', 'escalacion', 'modelocaja', 'intereses', 'calendario', 'auditoria', 'graficos', 'flujoscaja', 'reportecierre', 'interpretacion'];

function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index').setTitle(STORE_NAME)
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/* ---------- utilidades ---------- */
// correo del pase «email|marca de tiempo|firma» si la firma es buena y no ha caducado
function tkEmail_(tk) {
  const p = String(tk || '').split('|'); if (p.length !== 3) return '';
  const sig = Utilities.computeHmacSha256Signature(p[0] + '|' + p[1], STORE_SECRET).map(b => ('0' + (b & 255).toString(16)).slice(-2)).join('');
  if (sig !== p[2] || Math.abs(Date.now() - +p[1]) > TICKET_HOURS * 36e5) return '';
  return okEmail_(p[0]) ? p[0].toLowerCase() : '';
}
function me_() {
  const e = (Session.getActiveUser().getEmail() || '').toLowerCase() || tkEmail_(TK_);
  if (!e) throw new Error('NO_USER: el almacén no puede saber quién eres (¿cuenta fuera de la organización?)');
  return e;
}
function root_() {
  if (STORE_FOLDER_ID) return DriveApp.getFolderById(STORE_FOLDER_ID);
  const pr = PropertiesService.getScriptProperties(), id = pr.getProperty('ROOT');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) {} }
  const it = DriveApp.getFoldersByName(STORE_NAME), f = it.hasNext() ? it.next() : DriveApp.createFolder(STORE_NAME);
  pr.setProperty('ROOT', f.getId());
  return f;
}
const now_ = () => new Date().toISOString();
const cleanEmail_ = s => String(s || '').trim().toLowerCase();
const okEmail_ = s => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s);
function okApp_(app) { if (APPS_.indexOf(app) < 0) throw new Error('Aplicación desconocida: ' + app); return app; }

// índice de todos los archivos: {docs: {id: meta}} en «index.json» de la carpeta (con copia en la caché)
function idxFile_() {
  const pr = PropertiesService.getScriptProperties(), id = pr.getProperty('INDEX');
  if (id) { try { const f = DriveApp.getFileById(id); if (!f.isTrashed()) return f; } catch (e) {} }
  const r = root_(), it = r.getFilesByName('index.json'), f = it.hasNext() ? it.next() : r.createFile('index.json', '{"docs":{}}', 'application/json');
  pr.setProperty('INDEX', f.getId());
  return f;
}
function readIdx_() {
  const c = CacheService.getScriptCache().get('idx');
  if (c) { try { return JSON.parse(c); } catch (e) {} }
  let o; try { o = JSON.parse(idxFile_().getBlob().getDataAsString('UTF-8')); } catch (e) { o = null; }
  o = o && o.docs ? o : {docs: {}};
  const s = JSON.stringify(o); if (s.length < 95000) CacheService.getScriptCache().put('idx', s, 21600);
  return o;
}
function writeIdx_(o) {
  const s = JSON.stringify(o);
  idxFile_().setContent(s);
  const c = CacheService.getScriptCache(); if (s.length < 95000) c.put('idx', s, 21600); else c.remove('idx');
}
// cambios en el índice siempre con el candado del script
function withLock_(fn) {
  const l = LockService.getScriptLock(); l.waitLock(25000);
  try { CacheService.getScriptCache().remove('idx'); return fn(); } finally { l.releaseLock(); }
}

function roleOf_(m, e) {
  if (!m) return '';
  if (m.owner === e) return 'owner';
  if ((m.editors || []).indexOf(e) >= 0) return 'editor';
  if ((m.viewers || []).indexOf(e) >= 0) return 'viewer';
  return '';
}
function need_(m, e, min) {
  const r = roleOf_(m, e), rank = {viewer: 1, editor: 2, owner: 3};
  if (!m) throw new Error('NOT_FOUND: el archivo no existe o se ha eliminado');
  if (!r || rank[r] < rank[min]) throw new Error(min === 'owner' ? 'Solo el propietario puede hacer esto' : r ? 'Solo tienes permiso de lectura' : 'NO_ACCESS: no tienes acceso a este archivo');
  return r;
}
// lo que ve la app de cada archivo
function pub_(m, e) {
  return {id: m.id, app: m.app, name: m.name, owner: m.owner, editors: m.editors || [], viewers: m.viewers || [], role: roleOf_(m, e),
    created: m.created, updated: m.updated, updatedBy: m.updatedBy, rev: m.rev, size: m.size || 0};
}
function vFolder_(m) {
  if (m.vfolder) { try { return DriveApp.getFolderById(m.vfolder); } catch (e) {} }
  const f = root_().createFolder('versiones ' + m.id); m.vfolder = f.getId(); return f;
}
// guarda una versión (el contenido recién guardado) y borra las de más de KEEP_DAYS días
function snapshot_(m, content, e) {
  const vf = vFolder_(m), t = now_();
  vf.createFile(t.replace(/[:.]/g, '-') + '__' + e + '.json', content, 'application/json');
  m.lastSnap = t;
  const lim = Date.now() - KEEP_DAYS * 864e5, it = vf.getFiles();
  while (it.hasNext()) { const f = it.next(); if (f.getDateCreated().getTime() < lim) f.setTrashed(true); }
}

/* ---------- funciones que llaman las apps (por Index.html) ---------- */
function whoami() { return {email: me_()}; }

// archivos de una app que puede ver este usuario
function list(app) {
  okApp_(app); const e = me_(), d = readIdx_().docs, out = [];
  for (const id in d) { const m = d[id]; if (m.app === app && roleOf_(m, e)) out.push(pub_(m, e)); }
  out.sort((a, b) => String(b.updated).localeCompare(String(a.updated)));
  return {email: e, docs: out};
}

function listAll() {
  const e = me_(), d = readIdx_().docs, out = [], r = root_(), folder = r.getId();
  // dueño del almacén = dueño de su carpeta en Drive (sin pedir permisos nuevos): solo él puede abrir esas rutas
  // en una unidad compartida (empresa) la carpeta no tiene dueño: vale quien implementa el almacén (se ejecuta como él)
  let own = ''; try { const o = r.getOwner(); own = String(o && o.getEmail() || '').toLowerCase(); } catch (x) {}
  if (!own) try { own = String(Session.getEffectiveUser().getEmail() || '').toLowerCase(); } catch (x) {}
  // enlace y ruta en Drive para el dueño del almacén y para tus propios archivos (Drive pide la cuenta del almacén al abrirlos)
  let path = STORE_NAME; try { path = r.getName(); } catch (x) {}
  for (const id in d) { const m = d[id], ro = roleOf_(m, e); if (ro) { const p = pub_(m, e); p.drive = e === own || ro === 'owner' ? {file:'https://drive.google.com/file/d/' + m.file + '/view', folder:'https://drive.google.com/drive/folders/' + folder, path:path} : null; out.push(p); } }
  out.sort((a, b) => String(b.updated).localeCompare(String(a.updated)));
  return {email:e, docs:out};
}

function create(app, name, content) {
  okApp_(app); const e = me_();
  return withLock_(() => {
    const o = readIdx_(), id = Utilities.getUuid().replace(/-/g, '').slice(0, 20), t = now_();
    const f = root_().createFile(id + '.json', String(content || ''), 'application/json');
    const m = {id: id, app: app, name: String(name || 'Sin nombre').slice(0, 200), owner: e, editors: [], viewers: [], file: f.getId(),
      created: t, updated: t, updatedBy: e, rev: 1, size: String(content || '').length};
    snapshot_(m, String(content || ''), e); m.lastSession = '';
    o.docs[id] = m; writeIdx_(o);
    return pub_(m, e);
  });
}

function open(id) {
  const e = me_(), m = readIdx_().docs[id]; need_(m, e, 'viewer');
  return {doc: pub_(m, e), content: DriveApp.getFileById(m.file).getBlob().getDataAsString('UTF-8')};
}

// guarda el contenido si nadie lo ha guardado después (rev = revisión que conocía la app); force = sobrescribir igualmente
function save(id, content, rev, name, session, force) {
  const e = me_();
  return withLock_(() => {
    const o = readIdx_(), m = o.docs[id]; need_(m, e, 'editor');
    if (!force && rev && m.rev !== rev) return {conflict: true, doc: pub_(m, e)};
    content = String(content || '');
    DriveApp.getFileById(m.file).setContent(content);
    m.rev = (m.rev || 0) + 1; m.updated = now_(); m.updatedBy = e; m.size = content.length;
    if (name) m.name = String(name).slice(0, 200);
    if (session !== m.lastSession || !m.lastSnap || Date.now() - new Date(m.lastSnap).getTime() > SNAP_MIN * 6e4) { snapshot_(m, content, e); m.lastSession = session || ''; }
    writeIdx_(o);
    return {doc: pub_(m, e)};
  });
}

function rename(id, name) {
  const e = me_();
  return withLock_(() => { const o = readIdx_(), m = o.docs[id]; need_(m, e, 'editor'); m.name = String(name || '').slice(0, 200) || m.name; writeIdx_(o); return pub_(m, e); });
}

// role: 'editor' | 'viewer' | '' (quitar). emails: uno o varios separados por comas
function share(id, emails, role) {
  const e = me_();
  return withLock_(() => {
    const o = readIdx_(), m = o.docs[id]; need_(m, e, 'owner');
    const list = String(emails || '').split(/[,;\s]+/).map(cleanEmail_).filter(Boolean);
    const bad = list.filter(x => !okEmail_(x)); if (bad.length) throw new Error('Correo no válido: ' + bad.join(', '));
    list.forEach(x => {
      if (x === m.owner) return;
      m.editors = (m.editors || []).filter(y => y !== x); m.viewers = (m.viewers || []).filter(y => y !== x);
      if (role === 'editor') m.editors.push(x); else if (role === 'viewer') m.viewers.push(x);
    });
    writeIdx_(o);
    return pub_(m, e);
  });
}

// el propietario pasa a ser otra persona; el anterior queda como editor
function transfer(id, email) {
  const e = me_(), to = cleanEmail_(email); if (!okEmail_(to)) throw new Error('Correo no válido');
  return withLock_(() => {
    const o = readIdx_(), m = o.docs[id]; need_(m, e, 'owner');
    m.editors = (m.editors || []).filter(y => y !== to); m.viewers = (m.viewers || []).filter(y => y !== to);
    m.owner = to; m.editors.push(e); writeIdx_(o);
    return pub_(m, e);
  });
}

// propietario: elimina el archivo (a la papelera de Drive, con sus versiones); los demás: lo quitan de su lista
function remove(id) {
  const e = me_();
  return withLock_(() => {
    const o = readIdx_(), m = o.docs[id]; const r = need_(m, e, 'viewer');
    if (r === 'owner') {
      try { DriveApp.getFileById(m.file).setTrashed(true); } catch (x) {}
      if (m.vfolder) { try { DriveApp.getFolderById(m.vfolder).setTrashed(true); } catch (x) {} }
      delete o.docs[id];
    } else { m.editors = (m.editors || []).filter(y => y !== e); m.viewers = (m.viewers || []).filter(y => y !== e); }
    writeIdx_(o);
    return {ok: true, deleted: r === 'owner'};
  });
}

function versions(id) {
  const e = me_(), m = readIdx_().docs[id]; need_(m, e, 'viewer');
  if (!m.vfolder) return [];
  const out = [], it = DriveApp.getFolderById(m.vfolder).getFiles(), lim = Date.now() - KEEP_DAYS * 864e5;
  while (it.hasNext()) { const f = it.next(); if (f.isTrashed() || f.getDateCreated().getTime() < lim) continue;
    const by = (f.getName().split('__')[1] || '').replace(/\.json$/, '');
    out.push({vid: f.getId(), at: f.getDateCreated().toISOString(), by: by, size: f.getSize()}); }
  out.sort((a, b) => b.at.localeCompare(a.at));
  return out;
}
function version(id, vid) {
  const e = me_(), m = readIdx_().docs[id]; need_(m, e, 'viewer');
  const f = DriveApp.getFileById(vid), it = f.getParents();
  if (!it.hasNext() || it.next().getId() !== m.vfolder) throw new Error('Versión no válida');
  return f.getBlob().getDataAsString('UTF-8');
}

// quién más tiene abierto el archivo para editarlo (aviso «Ana también lo está editando»)
function ping(id, session) {
  const e = me_(), m = readIdx_().docs[id]; const r = need_(m, e, 'viewer');
  const c = CacheService.getScriptCache(), k = 'pr_' + id, t = Date.now();
  let p = {}; try { p = JSON.parse(c.get(k) || '{}'); } catch (x) {}
  for (const s in p) if (t - p[s].t > 90000) delete p[s];
  if (r !== 'viewer') p[session || e] = {e: e, t: t};
  c.put(k, JSON.stringify(p), 600);
  const others = []; for (const s in p) if (s !== session && p[s].e !== e && others.indexOf(p[s].e) < 0) others.push(p[s].e);
  return {others: others, rev: m.rev, updatedBy: m.updatedBy, updated: m.updated};
}

/* ---------- entrada única desde Index.html: la función pedida, sus argumentos y el pase del usuario ---------- */
const API_ = {whoami: whoami, list: list, listAll: listAll, create: create, open: open, save: save, rename: rename, share: share, transfer: transfer, remove: remove, versions: versions, version: version, ping: ping};
function call(fn, args, tk) {
  if (!Object.prototype.hasOwnProperty.call(API_, fn)) throw new Error('Función no permitida: ' + fn);
  TK_ = String(tk || '');
  return API_[fn].apply(null, args || []);
}
