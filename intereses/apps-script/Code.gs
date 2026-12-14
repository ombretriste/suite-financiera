/**
 * Intereses de Demora · aplicación web de Google Apps Script.
 * Sirve la app (Index.html) y le da acceso a Google Drive: cálculos .json, exportaciones a Excel y conversión
 * directa a Hojas de cálculo (Sheets) de Google. También descarga los tipos oficiales del BCE si el navegador no puede.
 */
const FOLDER_NAME = 'Intereses de Demora';
// Para que todo el equipo trabaje en la misma carpeta (por ejemplo, en una Unidad compartida), pega aquí su ID:
// es la parte final de la dirección de la carpeta en Drive (…/folders/<ID>). Vacío = carpeta «Intereses de Demora» en el Drive de cada usuario.
const FOLDER_ID = '';

// Almacén en la nube de la Suite Financiera (proyecto suite/store, ver su LEEME.md): pega aquí su dirección …/exec.
// Con ella los cálculos se guardan solos en la nube y se comparten desde la app; vacío = Google Drive como hasta ahora.
// (Dentro de la suite manda SUITE_STORE_URL de suite/server.gs.)
const STORE_URL = 'https://script.google.com/macros/s/AKfycbytU9udhe_8KJvU_dejsmbmE81vtMIZOd7VA3B3iUfx-OqDrN_HtQMkYS0bdA8W7AzG/exec';

function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('Intereses de Demora')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

// carpeta de la app (la indicada en FOLDER_ID o, si no, una con su nombre que se crea la primera vez)
function folder_() {
  if (FOLDER_ID) return DriveApp.getFolderById(FOLDER_ID);
  const it = DriveApp.getFoldersByName(FOLDER_NAME);
  return it.hasNext() ? it.next() : DriveApp.createFolder(FOLDER_NAME);
}
const stamp_ = f => f.getLastUpdated().toISOString();

// navegador de carpetas para «Guardar como…» y «Abrir»: id '' = carpeta de la aplicación, 'root' = Mi unidad,
// 'shared' = Compartido conmigo, o el id de una carpeta. Devuelve la ruta, las subcarpetas y los cálculos (.json)
function browse(id) {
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

function loadModel(id) {
  const f = DriveApp.getFileById(id);
  return {id: id, name: f.getName(), updated: stamp_(f), content: f.getBlob().getDataAsString('UTF-8'), canEdit: canEdit_(id)};
}

// ¿puede este usuario modificar el archivo? (lector o comentarista = no). Si Drive no contesta, se supone que sí
function canEdit_(id) {
  try {
    const res = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + id + '?fields=capabilities(canEdit)&supportsAllDrives=true',
      {headers: {Authorization: 'Bearer ' + ScriptApp.getOAuthToken()}, muteHttpExceptions: true});
    if (res.getResponseCode() >= 300) return true;
    const c = JSON.parse(res.getContentText() || '{}').capabilities;
    return !c || c.canEdit !== false;
  } catch (e) { return true; }
}

// guarda el cálculo. Si ya tiene archivo lo sobrescribe, salvo que otra persona lo haya guardado después de que
// este usuario lo abriera (expected = fecha de modificación que conocía): entonces avisa sin guardar.
function saveModel(name, content, id, expected, folderId) {
  name = /\.json$/i.test(name) ? name : name + '.json';
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    if (id) {
      let f = null;
      try { f = DriveApp.getFileById(id); } catch (e) { f = null; }
      if (f && !f.isTrashed()) {
        if (expected && stamp_(f) !== expected) return {conflict: true, id: id, name: f.getName(), updated: stamp_(f)};
        if (!canEdit_(id)) return {readonly: true, id: id, name: f.getName()};   // compartido solo para ver: no se toca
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

// exportaciones (Excel…): llegan en base64 y se guardan en la carpeta
function saveFile(name, base64, mime) {
  const blob = Utilities.newBlob(Utilities.base64Decode(base64), mime, name);
  return folder_().createFile(blob).getUrl();
}

// guarda un PDF adjunto en la subcarpeta «Adjuntos» de la aplicación
function saveAttachment(name, base64, mime) {
  const root = folder_(), it = root.getFoldersByName('Adjuntos'), dir = it.hasNext() ? it.next() : root.createFolder('Adjuntos');
  const f = dir.createFile(Utilities.newBlob(Utilities.base64Decode(base64), mime || 'application/octet-stream', name));
  return {id: f.getId(), url: f.getUrl()};
}

// exporta a Hojas de cálculo (target 'sheets', a partir de un .xlsx) o a Presentaciones (target 'slides', a partir de un .pptx):
// sube el archivo a la carpeta pidiendo a Drive que lo convierta al formato de Google, y devuelve su dirección
function saveConverted(name, base64, mime, target) {
  const gm = target === 'slides' ? 'application/vnd.google-apps.presentation' : 'application/vnd.google-apps.spreadsheet';
  const meta = {name: name, mimeType: gm, parents: [folder_().getId()]};
  const b = 'intereses-demora-' + Utilities.getUuid();
  const pre = '--' + b + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + JSON.stringify(meta) + '\r\n--' + b + '\r\nContent-Type: ' + mime + '\r\n\r\n';
  const payload = Utilities.newBlob(pre).getBytes().concat(Utilities.base64Decode(base64)).concat(Utilities.newBlob('\r\n--' + b + '--').getBytes());
  const res = UrlFetchApp.fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id,webViewLink', {
    method: 'post', contentType: 'multipart/related; boundary=' + b, payload: payload,
    headers: {Authorization: 'Bearer ' + ScriptApp.getOAuthToken()}, muteHttpExceptions: true});
  const out = JSON.parse(res.getContentText() || '{}');
  if (res.getResponseCode() >= 300 || !out.id) throw new Error((out.error && out.error.message) || 'Drive no ha podido convertir el archivo (' + res.getResponseCode() + ')');
  return out.webViewLink || 'https://drive.google.com/open?id=' + out.id;
}

// tipos oficiales del BCE (portal de datos del Banco Central Europeo): fechas de cambio de la serie indicada
// (MRR_FR = operaciones principales, DFR = facilidad de depósito, MLFR = facilidad marginal de crédito), en CSV
function ecbCsv(key, from) {
  if (['MRR_FR', 'DFR', 'MLFR'].indexOf(key) < 0) throw new Error('Serie del BCE no válida');
  const url = 'https://data-api.ecb.europa.eu/service/data/FM/B.U2.EUR.4F.KR.' + key + '.LEV?format=csvdata&detail=dataonly&startPeriod=' + encodeURIComponent(from || '2015-01-01');
  const res = UrlFetchApp.fetch(url, {muteHttpExceptions: true});
  if (res.getResponseCode() >= 300) throw new Error('El BCE ha respondido ' + res.getResponseCode());
  return res.getContentText();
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
function translateTexts(lang, list) { return translate_(lang, list); }


// ---------- almacén en la nube ----------
// pase para el almacén: dice quién es el usuario (el almacén se ejecuta con la cuenta de quien lo implementó y no ve el
// correo de las cuentas de Gmail ajenas). Misma clave que STORE_SECRET de suite/store/Code.gs.
const STORE_SECRET = 'PEGA_AQUI_STORE_SECRET';
// correo de quien usa la app: si Google no lo da (proyecto sin el permiso de ver el correo), el dueño de su propia unidad de Drive
function userEmail_() {
  let e = ''; try { e = Session.getActiveUser().getEmail(); } catch (x) {}
  if (!e) try { e = Session.getEffectiveUser().getEmail(); } catch (x) {}
  if (!e) try { const o = DriveApp.getRootFolder().getOwner(); e = o && o.getEmail(); } catch (x) {}
  return String(e || '').toLowerCase();
}
function storeTicket() {
  const e = userEmail_(); if (!e) return '';
  const ts = String(Date.now());
  return e + '|' + ts + '|' + Utilities.computeHmacSha256Signature(e + '|' + ts, STORE_SECRET).map(b => ('0' + (b & 255).toString(16)).slice(-2)).join('');
}
function storeUrl() { return (typeof SUITE_STORE_URL !== 'undefined' && SUITE_STORE_URL) || STORE_URL || ''; }
// dirección para abrir un archivo de la nube: la de la suite (?app=intereses&doc=…) o la de esta app (?doc=…)
function docLink_(id) {
  // en la suite: la implementación para personas de fuera (EXTERNAL_URL, solo esta app) si existe; si no, la de siempre
  const ext = typeof EXTERNAL_URL !== 'undefined' && EXTERNAL_URL;
  const base = ext ? EXTERNAL_URL + '?app=intereses&' : typeof hubUrl_ === 'function' ? hubUrl_() + '?app=intereses&' : ScriptApp.getService().getUrl() + '?';
  return base + 'doc=' + encodeURIComponent(id);
}
// aviso por correo al compartir: lo envía la cuenta de quien comparte (con su nombre), con el enlace al archivo
function shareMail(to, name, id, role, message, lang) {
  to = (Array.isArray(to) ? to : String(to || '').split(/[,;\s]+/)).map(x => String(x).trim()).filter(x => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x));
  if (!to.length) return 0;
  const en = lang && lang !== 'es', me = Session.getActiveUser().getEmail(), link = docLink_(id);
  const T = en ? {s: me + ' shared “' + name + '” with you', r: role === 'editor' ? 'edit' : 'view', h: me + ' has shared a Late Payment Interest calculation with you so that you can ', b: 'Open “' + name + '”', f: 'You can also find it in Late Payment Interest › Open › Shared with me.'}
    : {s: me + ' ha compartido «' + name + '» contigo', r: role === 'editor' ? 'editarlo' : 'verlo', h: me + ' ha compartido contigo un cálculo de Intereses de Demora para que puedas ', b: 'Abrir «' + name + '»', f: 'También lo tienes en Intereses de Demora › Abrir › Compartidos conmigo.'};
  const e = x => String(x).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
  const html = '<div style="font:14px/1.5 Segoe UI,Arial,sans-serif;color:#242424;max-width:560px">'
    + '<p>' + e(T.h + T.r) + '.</p>' + (message ? '<p style="border-left:3px solid #0f6cbd;padding:4px 10px;color:#424242">' + e(message).replace(/\n/g, '<br>') + '</p>' : '')
    + '<p><a href="' + e(link) + '" style="display:inline-block;background:#0f6cbd;color:#fff;text-decoration:none;padding:9px 16px;border-radius:4px;font-weight:600">' + e(T.b) + '</a></p>'
    + '<p style="color:#616161;font-size:12px">' + e(T.f) + '</p></div>';
  to.forEach(x => MailApp.sendEmail({to: x, subject: T.s, htmlBody: html, body: T.h + T.r + '.\n\n' + (message ? message + '\n\n' : '') + link, replyTo: me}));
  return to.length;
}
