/**
 * Gestión de Auditoría · aplicación web de Google Apps Script.
 *
 * Se ejecuta con la cuenta del administrador principal (quien la implementa):
 *  - Administradores: entran a la app completa con el enlace de administrador (?k=<clave>). Para verlo, ejecuta
 *    enlaceAdministrador() en el editor (Ver › Registros) después de implementar.
 *  - Responsables: entran a un formulario sencillo con su enlace personal (?f=<auditoría>&t=<clave de la persona>),
 *    que va en los correos de aviso. Solo ven sus peticiones; pueden adjuntar, comentar e indicar si la entrega es parcial o completa.
 *    Cada envío del formulario manda un correo a los administradores con el cambio.
 */
const FOLDER_NAME = 'Gestión de Auditoría';
// Para que todos los administradores vean las auditorías y los adjuntos en Drive, usa una carpeta compartida
// (por ejemplo en una Unidad compartida) y pega aquí su ID: la parte final de su dirección (…/folders/<ID>).
// Vacío = carpeta «Gestión de Auditoría» en el Drive del administrador principal.
const FOLDER_ID = '';

/* ---------- páginas ---------- */
function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.t) return page_('Form', 'Auditoría');
  if (isAdmin_(p.k)) return page_('Index', 'Gestión de Auditoría');
  return HtmlService.createHtmlOutput('<div style="font:15px/1.5 -apple-system,Segoe UI,Arial,sans-serif;max-width:560px;margin:60px auto;padding:0 20px">'
    + '<h2 style="font-weight:600">Acceso restringido · Restricted access</h2>'
    + '<p>Para responder a una petición de auditoría usa el enlace que has recibido por correo.<br>To answer an audit request, use the link you received by email.</p></div>')
    .setTitle('Gestión de Auditoría');
}
function page_(file, title) {
  return HtmlService.createHtmlOutputFromFile(file).setTitle(title).addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/* ---------- acceso de administrador ---------- */
function adminKey_() {
  const pr = PropertiesService.getScriptProperties();
  let k = pr.getProperty('ADMIN_KEY');
  if (!k) { k = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '').slice(0, 8); pr.setProperty('ADMIN_KEY', k); }
  return k;
}
function isOwner_() {
  try { const a = Session.getActiveUser().getEmail(); return !!a && a === Session.getEffectiveUser().getEmail(); } catch (e) { return false; }
}
const isAdmin_ = k => (!!k && k === adminKey_()) || isOwner_();
function admin_(k) { if (!isAdmin_(k)) throw new Error('Sin permiso de administrador · Not authorised'); }

// ejecútala desde el editor después de implementar: el registro muestra el enlace de administrador
function enlaceAdministrador() {
  const u = ScriptApp.getService().getUrl() + '?k=' + adminKey_();
  Logger.log('Enlace de administrador: ' + u);
  return u;
}
// por si el enlace se ha compartido con quien no debía: crea una clave nueva (el enlace anterior deja de funcionar)
function nuevaClaveAdministrador() {
  PropertiesService.getScriptProperties().deleteProperty('ADMIN_KEY');
  return enlaceAdministrador();
}

/* ---------- Drive ---------- */
// carpeta de la app (la indicada en FOLDER_ID o, si no, una con su nombre que se crea la primera vez)
function folder_() {
  if (FOLDER_ID) return DriveApp.getFolderById(FOLDER_ID);
  const it = DriveApp.getFoldersByName(FOLDER_NAME);
  return it.hasNext() ? it.next() : DriveApp.createFolder(FOLDER_NAME);
}
// subcarpeta (se crea si no existe)
function sub_(parent, name) {
  name = String(name || '').replace(/[\\\/:*?"<>|]+/g, ' ').trim().slice(0, 120) || 'Sin nombre';
  const it = parent.getFoldersByName(name);
  return it.hasNext() ? it.next() : parent.createFolder(name);
}
const stamp_ = f => f.getLastUpdated().toISOString();
const dlUrl_ = id => 'https://drive.google.com/uc?export=download&id=' + id;
const attFolder_ = (audit, ref) => sub_(sub_(sub_(folder_(), 'Adjuntos'), audit), ref);
const auditName_ = s => s.name || [s.audit && s.audit.entity, s.audit && s.audit.year].filter(String).join(' ') || 'Auditoría';

// quién está usando la app, la clave y la dirección de la aplicación web (para los enlaces de los correos)
function whoAmI(k) {
  admin_(k);
  let email = '';
  try { email = Session.getActiveUser().getEmail(); } catch (e) { email = ''; }
  return {email: email, url: ScriptApp.getService().getUrl(), key: adminKey_()};
}

// navegador de carpetas para «Guardar como…» y «Abrir»: id '' = carpeta de la aplicación, 'root' = Mi unidad,
// 'shared' = Compartido conmigo, o el id de una carpeta. Devuelve la ruta, las subcarpetas y las auditorías (.json)
function browse(k, id) {
  admin_(k);
  id = id || '';
  const out = {id: id, root: ['', 'root', 'shared'].indexOf(id) >= 0 ? id : null, path: [], folders: [], files: [], canWrite: true};
  const addFolders = it => { let n = 0; while (it.hasNext() && n++ < 300) { const f = it.next(); out.folders.push({id: f.getId(), name: f.getName()}); } };
  const addFiles = it => { let n = 0; while (it.hasNext() && n < 300) { const f = it.next();
    if (/\.json$/i.test(f.getName())) { out.files.push({id: f.getId(), name: f.getName(), updated: stamp_(f)}); n++; } } };
  if (id === 'shared') {
    out.canWrite = false;
    out.path = [{id: 'shared', name: 'Compartido conmigo'}];
    addFolders(DriveApp.searchFolders('sharedWithMe and trashed = false'));
    addFiles(DriveApp.searchFiles("sharedWithMe and trashed = false and title contains '.json'"));
  } else {
    const f = folderById_(id);
    out.id = f.getId();
    let p = f, guard = 0;
    while (p && guard++ < 15) {
      out.path.unshift({id: p.getId(), name: p.getName()});
      let it; try { it = p.getParents(); } catch (e) { break; }   // carpetas superiores sin acceso: la ruta empieza aquí
      p = it.hasNext() ? it.next() : null;
    }
    addFolders(f.searchFolders('trashed = false'));
    addFiles(f.searchFiles("trashed = false and title contains '.json'"));
  }
  out.folders.sort((a, b) => a.name.localeCompare(b.name));
  out.files.sort((a, b) => b.updated.localeCompare(a.updated));
  return out;
}
function folderById_(id) {
  if (!id) return folder_();
  if (id === 'root') return DriveApp.getRootFolder();
  return DriveApp.getFolderById(id);
}

function loadModel(k, id) {
  admin_(k);
  const f = DriveApp.getFileById(id);
  return {id: id, name: f.getName(), updated: stamp_(f), content: f.getBlob().getDataAsString('UTF-8')};
}
// fecha de modificación (la app la consulta cada pocos minutos para ver si hay cambios del equipo)
function stamp(k, id) { admin_(k); return stamp_(DriveApp.getFileById(id)); }

// guarda la auditoría. Si ya tiene archivo lo sobrescribe, salvo que otra persona (o un responsable desde su formulario)
// lo haya guardado después de que este usuario lo abriera (expected): entonces avisa sin guardar y la app combina los cambios.
// Los archivos nuevos se crean en folderId («Guardar como…») o, si no se indica, en la carpeta de la aplicación.
function saveModel(k, name, content, id, expected, folderId) {
  admin_(k);
  name = /\.json$/i.test(name) ? name : name + '.json';
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    if (id) {
      let f = null;
      try { f = DriveApp.getFileById(id); } catch (e) { f = null; }   // el archivo ya no existe: se crea otro
      if (f && !f.isTrashed()) {
        if (expected && stamp_(f) !== expected) return {conflict: true, id: id, name: f.getName(), updated: stamp_(f)};
        f.setContent(content);
        if (f.getName() !== name) f.setName(name);
        f = DriveApp.getFileById(id);
        return {id: id, name: f.getName(), updated: stamp_(f)};
      }
    }
    const dest = folderById_(folderId);
    const f = dest.createFile(name, content, 'application/json');
    return {id: f.getId(), name: f.getName(), updated: stamp_(f), folder: dest.getId()};
  } finally {
    lock.releaseLock();
  }
}

// adjunto subido por un administrador: carpeta de la aplicación › Adjuntos › <auditoría> › <referencia>
function uploadAttachment(k, audit, ref, name, base64, mime) {
  admin_(k);
  const f = attFolder_(audit, ref).createFile(Utilities.newBlob(Utilities.base64Decode(base64), mime || 'application/octet-stream', name));
  return {id: f.getId(), url: f.getUrl()};
}
// varios adjuntos en un .zip (en la carpeta «Descargas»), para descargarlos de una vez
function zipFiles(k, name, items) {
  admin_(k);
  const blobs = items.map(i => DriveApp.getFileById(i.fid).getBlob().setName(i.name));
  const f = sub_(folder_(), 'Descargas').createFile(Utilities.zip(blobs, name));
  return {id: f.getId(), url: f.getUrl(), dl: dlUrl_(f.getId())};
}

// exportaciones (Excel…): llegan en base64 y se guardan en la carpeta
function saveFile(k, name, base64, mime) {
  admin_(k);
  const blob = Utilities.newBlob(Utilities.base64Decode(base64), mime, name);
  return folder_().createFile(blob).getUrl();
}

/* ---------- Gmail (desde la cuenta del administrador principal) ---------- */
function sendMail(k, to, cc, subject, body) {
  admin_(k);
  const opts = {name: 'Gestión de Auditoría'};
  if (cc) opts.cc = cc;
  GmailApp.sendEmail(to, subject || '', body || '', opts);
  return true;
}
function createDraft(k, to, cc, subject, body) {
  admin_(k);
  GmailApp.createDraft(to || '', subject || '', body || '', cc ? {cc: cc} : {});
  return 'https://mail.google.com/mail/u/0/#drafts';
}

/* ---------- formulario de los responsables ---------- */
const low_ = s => String(s || '').trim().toLowerCase();
const nowISO_ = () => new Date().toISOString();
const today_ = () => Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
const id_ = () => Utilities.getUuid().replace(/-/g, '').slice(0, 8);
const BAD_LINK = 'Enlace no válido o caducado · Invalid or expired link';

function readAudit_(f) {
  let file, s;
  try { file = DriveApp.getFileById(f); s = JSON.parse(file.getBlob().getDataAsString('UTF-8')); } catch (e) { throw new Error(BAD_LINK); }
  if (!s || s.app !== 'auditoria') throw new Error(BAD_LINK);
  return {file: file, s: s};
}
function personByTok_(s, t) {
  const p = t && (s.people || []).filter(p => p.tok === t)[0];
  if (!p || !p.email) throw new Error(BAD_LINK);
  return p;
}
const mine_ = (r, p) => (r.resps || []).some(e => low_(e) === low_(p.email));
function reqOf_(s, p, reqId) {
  const r = (s.reqs || []).filter(r => r.id === reqId)[0];
  if (!r || !mine_(r, p)) throw new Error('Esta petición no está asignada a ti · This request is not assigned to you');
  ['com', 'att', 'log'].forEach(k => { if (!Array.isArray(r[k])) r[k] = []; });
  return r;
}
// lo que ve el responsable: solo sus peticiones (sin las que no aplican)
function view_(s, p) {
  let lang = p.lang || (s.mail && s.mail.lang) || 'es';
  if (lang !== 'es' && lang !== 'en') lang = 'en';   // el formulario está en español e inglés: francés y alemán lo ven en inglés
  return {audit: {entity: s.audit.entity, year: s.audit.year, firm: s.audit.firm, name: s.name}, me: {name: p.name || p.email, email: p.email, lang: lang},
    reqs: (s.reqs || []).filter(r => mine_(r, p) && r.st !== 'na').map(r => ({id: r.id, ref: r.ref, area: r.area, desc: r.desc, due: r.due, st: r.st, pct: r.pct || 0,
      com: (r.com || []).map(c => ({by: c.by, d: c.d, t: c.t})), att: (r.att || []).map(a => ({name: a.name, by: a.by, d: a.d}))}))};
}
// cambio en la auditoría desde el formulario: con bloqueo, leyendo y guardando el archivo
function withAudit_(f, t, fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    const x = readAudit_(f), p = personByTok_(x.s, t), out = fn(x.s, p);
    x.file.setContent(JSON.stringify(x.s));
    return {s: x.s, p: p, out: out};
  } finally {
    lock.releaseLock();
  }
}
const logF_ = (r, p, k, a) => { r.log.push({d: nowISO_(), by: p.name || p.email, e: p.email, k: k, a: a || [], via: 'form'}); r.u = nowISO_(); };

function formData(f, t) {
  const x = readAudit_(f);
  return view_(x.s, personByTok_(x.s, t));
}
// un archivo (se suben de uno en uno para no superar el tamaño máximo de cada llamada)
function formUpload(f, t, reqId, name, mime, base64) {
  const bytes = Utilities.base64Decode(base64);
  const res = withAudit_(f, t, (s, p) => {
    const r = reqOf_(s, p, reqId);
    const file = attFolder_(auditName_(s), r.ref).createFile(Utilities.newBlob(bytes, mime || 'application/octet-stream', name));
    r.att.push({id: id_(), name: name, size: bytes.length, type: mime || '', d: nowISO_(), by: p.name || p.email, e: p.email, kind: 'drive', url: file.getUrl(), fid: file.getId(), via: 'form'});
    logF_(r, p, 'att+', [name]);
    if (r.st === 'pend') { r.st = 'curso'; logF_(r, p, 'fld', ['st', 'pend', 'curso']); }
    return {name: name};
  });
  return res.out;
}
// comentario y/o entrega (o = {com, st:'' | 'parcial' | 'ok', pct, files:[nombres subidos]}); avisa a los administradores
function formSubmit(f, t, reqId, o) {
  o = o || {};
  const res = withAudit_(f, t, (s, p) => {
    const r = reqOf_(s, p, reqId), old = r.st, info = {com: String(o.com || '').trim(), files: o.files || [], st: null};
    if (info.com) { r.com.push({id: id_(), d: nowISO_(), by: p.name || p.email, e: p.email, t: info.com, via: 'form'}); logF_(r, p, 'com', [info.com]); }
    if (o.st === 'ok' && r.st !== 'ok' && r.st !== 'val') {
      r.st = 'ok'; r.pct = 100; if (!r.delivered) r.delivered = today_(); logF_(r, p, 'fld', ['st', old, 'ok']); info.st = 'ok';
    } else if (o.st === 'parcial') {
      const pct = Math.max(1, Math.min(99, Math.round(+o.pct || 50)));
      if (r.st !== 'parcial') logF_(r, p, 'fld', ['st', old, 'parcial']);
      if (r.pct !== pct) logF_(r, p, 'fld', ['pct', r.pct || 0, pct]);
      r.st = 'parcial'; r.pct = pct; delete r.delivered; info.st = 'parcial';
    }
    r.u = nowISO_();
    return {r: r, info: info, old: old};
  });
  try { notifyAdmins_(res.s, res.p, res.out.r, res.out.info, res.out.old); } catch (e) { console.error(e); }
  return view_(res.s, res.p);
}

/* ---------- aviso a los administradores ---------- */
const TX_ = {
  es: {aud: 'Auditoría', upd: 'ha actualizado', hi: 'Hola', did: 'ha actualizado esta petición desde su formulario:', area: 'Área', due: 'Fecha límite',
    st: 'Estado', com: 'Comentario', files: 'Archivos adjuntados', open: 'Abrir la aplicación', folder: 'Carpeta de adjuntos',
    S: {pend: 'Pendiente', curso: 'En curso', parcial: 'Entregada parcialmente', ok: 'Completada', val: 'Validada por auditor', na: 'No aplica'}},
  en: {aud: 'Audit', upd: 'updated', hi: 'Hello', did: 'updated this request from their form:', area: 'Area', due: 'Due date',
    st: 'Status', com: 'Comment', files: 'Attached files', open: 'Open the app', folder: 'Attachments folder',
    S: {pend: 'Pending', curso: 'In progress', parcial: 'Partially delivered', ok: 'Completed', val: 'Validated by auditor', na: 'Not applicable'}},
  fr: {aud: 'Audit', upd: 'a mis à jour', hi: 'Bonjour', did: 'a mis à jour cette demande depuis son formulaire :', area: 'Domaine', due: 'Échéance',
    st: 'Statut', com: 'Commentaire', files: 'Fichiers joints', open: 'Ouvrir l’application', folder: 'Dossier des pièces jointes',
    S: {pend: 'En attente', curso: 'En cours', parcial: 'Livrée partiellement', ok: 'Terminée', val: 'Validée par l’auditeur', na: 'Sans objet'}},
  de: {aud: 'Prüfung', upd: 'hat aktualisiert', hi: 'Hallo', did: 'hat diese Anfrage über das Formular aktualisiert:', area: 'Bereich', due: 'Fälligkeitsdatum',
    st: 'Status', com: 'Kommentar', files: 'Angehängte Dateien', open: 'App öffnen', folder: 'Ordner der Anhänge',
    S: {pend: 'Ausstehend', curso: 'In Bearbeitung', parcial: 'Teilweise geliefert', ok: 'Erledigt', val: 'Vom Prüfer bestätigt', na: 'Entfällt'}}};
const dmy_ = d => d ? d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4) : '';
function notifyAdmins_(s, p, r, info, old) {
  const mode = (s.mail && s.mail.notify) || 'all';
  if (mode === 'off') return;
  const to = (s.people || []).filter(x => x.adm && (mode !== 'main' || x.adm === 'main') && x.email && low_(x.email) !== low_(p.email));
  if (!to.length) return;
  const audit = [s.audit.entity, s.audit.year].filter(String).join(' '), app = ScriptApp.getService().getUrl() + '?k=' + adminKey_();
  const files = r.att.filter(a => a.via === 'form' && info.files.indexOf(a.name) >= 0).slice(-info.files.length);
  to.forEach(a => {
    const T = TX_[a.lang || (s.mail && s.mail.lang) || 'es'] || TX_.es, who = p.name || p.email;
    const lines = [T.hi + ' ' + String(a.name || '').split(' ')[0] + ',', '', who + ' ' + T.did, '',
      r.ref + ' · ' + r.desc, T.area + ': ' + (r.area || '—') + (r.due ? ' · ' + T.due + ': ' + dmy_(r.due) : ''), ''];
    if (info.st) lines.push(T.st + ': ' + T.S[old] + ' → ' + T.S[r.st] + (r.st === 'parcial' ? ' (' + r.pct + ' %)' : ''), '');
    if (info.com) lines.push(T.com + ':', info.com, '');
    if (files.length) { lines.push(T.files + ':'); files.forEach(f => lines.push('• ' + f.name + ' — ' + f.url)); lines.push(''); }
    lines.push(T.open + ': ' + app);
    GmailApp.sendEmail(a.email, '[' + T.aud + (audit ? ' ' + audit : '') + '] ' + who + ' ' + T.upd + ' ' + r.ref, lines.join('\n'), {name: 'Gestión de Auditoría'});
  });
}

// ---------- francés y alemán: traducción automática de los textos de la app (a partir de su inglés) ----------
// La app pide aquí los textos que aún no tiene traducidos; se guardan en «Traducciones fr.json» / «… de.json» de su
// carpeta para no volver a traducirlos. Devuelve {texto en inglés: traducción}.
function translate_(lang, list) {
  if (['fr', 'de'].indexOf(lang) < 0) throw new Error('Idioma no válido');
  list = (list || []).map(String).filter(s => s && s.length <= 3000).slice(0, 400);
  const name = 'Traducciones ' + lang + '.json', dir = folder_(), it = dir.getFilesByName(name), file = it.hasNext() ? it.next() : null;
  let dict = {};
  if (file) { try { dict = JSON.parse(file.getBlob().getDataAsString('UTF-8')) || {}; } catch (e) { dict = {}; } }
  const todo = list.filter(s => !(s in dict));
  if (todo.length) {
    const plain = todo.filter(s => s.indexOf('\n') < 0 && s.indexOf('<') < 0), other = todo.filter(s => plain.indexOf(s) < 0);
    for (let i = 0; i < plain.length;) {   // de varios en varios, una línea cada uno; si no vuelven las mismas líneas, uno a uno
      const part = []; let len = 0;
      while (i < plain.length && len + plain[i].length < 4000) { part.push(plain[i]); len += plain[i].length + 1; i++; }
      if (!part.length) { part.push(plain[i]); i++; }
      let out = null;
      try { out = LanguageApp.translate(part.join('\n'), 'en', lang).split('\n'); } catch (e) { out = null; }
      if (out && out.length === part.length) part.forEach((s, n) => { dict[s] = out[n].trim() || s; });
      else part.forEach(s => { try { dict[s] = LanguageApp.translate(s, 'en', lang) || s; } catch (e) {} });
    }
    other.forEach(s => { try { dict[s] = LanguageApp.translate(s, 'en', lang, {contentType: s.indexOf('<') >= 0 ? 'html' : 'text'}) || s; } catch (e) {} });
    const json = JSON.stringify(dict);
    if (file) file.setContent(json); else dir.createFile(name, json, 'application/json');
  }
  const res = {};
  list.forEach(s => { if (s in dict) res[s] = dict[s]; });
  return res;
}
function translateTexts(k, lang, list) { admin_(k); return translate_(lang, list); }
