/**
 * Calendario de Auditoría · aplicación web de Google Apps Script.
 * Sirve la app (Index.html) y le da acceso a Google Drive (calendarios .json y exportaciones Excel),
 * a Google Calendar (reuniones) y a Gmail (borradores para los responsables).
 */
const FOLDER_NAME = 'Calendario de Auditoría';
// Para que todo el equipo trabaje en la misma carpeta (por ejemplo, en una Unidad compartida), pega aquí su ID:
// es la parte final de la dirección de la carpeta en Drive (…/folders/<ID>). Vacío = carpeta «Calendario de Auditoría» en el Drive de cada usuario.
const FOLDER_ID = '';

function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('Calendario de Auditoría')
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
// 'shared' = Compartido conmigo, o el id de una carpeta. Devuelve la ruta, las subcarpetas y los calendarios (.json)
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
  return {id: id, name: f.getName(), updated: stamp_(f), content: f.getBlob().getDataAsString('UTF-8')};
}

// guarda el calendario. Si ya tiene archivo lo sobrescribe, salvo que otra persona lo haya guardado después de que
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

// exportaciones (Excel, .ics…): llegan en base64 y se guardan en la carpeta
function saveFile(name, base64, mime) {
  const blob = Utilities.newBlob(Utilities.base64Decode(base64), mime, name);
  return folder_().createFile(blob).getUrl();
}

// borrador de Gmail para un responsable (no se envía)
function createDraft(to, cc, subject, body) {
  const opt = {};
  if (cc) opt.cc = cc;
  GmailApp.createDraft(to || '', subject || '', body || '', opt);
  return 'https://mail.google.com/mail/u/0/#drafts';
}

// reunión en el calendario principal de quien usa la app: la crea o, si ya existe (o.id), la actualiza.
// o = {id, title, date 'aaaa-mm-dd', time 'hh:mm' (vacío = todo el día), dur (minutos), where, desc, guests 'a@x,b@y'}
// Los invitados se añaden sin enviarles la invitación; se puede enviar después desde Google Calendar.
function syncEvent(o) {
  const cal = CalendarApp.getDefaultCalendar();
  const p = o.date.split('-').map(Number), allDay = !o.time;
  let start, end;
  if (allDay) start = new Date(p[0], p[1] - 1, p[2]);
  else { const t = o.time.split(':').map(Number); start = new Date(p[0], p[1] - 1, p[2], t[0], t[1]); end = new Date(start.getTime() + (o.dur || 60) * 60000); }
  let ev = null;
  if (o.id) { try { ev = cal.getEventById(o.id); } catch (e) { ev = null; } }
  if (ev) {
    ev.setTitle(o.title || 'Reunión');
    if (allDay) ev.setAllDayDate(start); else ev.setTime(start, end);
    ev.setLocation(o.where || ''); ev.setDescription(o.desc || '');
    if (o.guests) o.guests.split(',').forEach(g => { if (g && !ev.getGuestByEmail(g)) ev.addGuest(g); });
  } else {
    const opt = {description: o.desc || '', location: o.where || ''};
    if (o.guests) { opt.guests = o.guests; opt.sendInvites = false; }
    ev = allDay ? cal.createAllDayEvent(o.title || 'Reunión', start, opt) : cal.createEvent(o.title || 'Reunión', start, end, opt);
  }
  return {id: ev.getId()};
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


// ---------- almacén en la nube de la Suite Financiera (suite/store, ver su LEEME.md) ----------
// Con su dirección, la app guarda sola en la nube, pregunta qué archivo abrir y comparte con aviso por correo; vacía = Google Drive.
// (Dentro de la suite manda SUITE_STORE_URL de suite/server.gs.)
const STORE_URL = 'https://script.google.com/macros/s/AKfycbytU9udhe_8KJvU_dejsmbmE81vtMIZOd7VA3B3iUfx-OqDrN_HtQMkYS0bdA8W7AzG/exec';
function storeUrl() { return (typeof SUITE_STORE_URL !== 'undefined' && SUITE_STORE_URL) || STORE_URL || ''; }
// dirección para abrir un archivo de la nube: la de la suite (?app=calendario&doc=…) o la de esta app (?doc=…)
function docLink_(id) {
  const base = typeof hubUrl_ === 'function' ? hubUrl_() + '?app=calendario&' : ScriptApp.getService().getUrl() + '?';
  return base + 'doc=' + encodeURIComponent(id);
}
// aviso por correo al compartir: lo envía la cuenta de quien comparte, con el enlace al archivo
function shareMail(to, name, id, role, message, lang) {
  to = (Array.isArray(to) ? to : String(to || '').split(/[,;\s]+/)).map(x => String(x).trim()).filter(x => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x));
  if (!to.length) return 0;
  const en = lang && lang !== 'es', me = Session.getActiveUser().getEmail(), link = docLink_(id), app = en ? 'Audit Calendar' : 'Calendario de Auditoría';
  const T = en ? {s: me + ' shared “' + name + '” with you', h: me + ' has shared “' + name + '” (' + app + ') with you so that you can ' + (role === 'editor' ? 'edit' : 'view') + ' it', b: 'Open “' + name + '”', f: 'You can also find it in ' + app + ' › Open › Shared with me.'}
    : {s: me + ' ha compartido «' + name + '» contigo', h: me + ' ha compartido contigo «' + name + '» (' + app + ') para que puedas ' + (role === 'editor' ? 'editarlo' : 'verlo'), b: 'Abrir «' + name + '»', f: 'También lo tienes en ' + app + ' › Abrir › Compartidos conmigo.'};
  const e = x => String(x).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
  const html = '<div style="font:14px/1.5 Segoe UI,Arial,sans-serif;color:#242424;max-width:560px"><p>' + e(T.h) + '.</p>'
    + (message ? '<p style="border-left:3px solid #0f6cbd;padding:4px 10px;color:#424242">' + e(message).replace(/\n/g, '<br>') + '</p>' : '')
    + '<p><a href="' + e(link) + '" style="display:inline-block;background:#0f6cbd;color:#fff;text-decoration:none;padding:9px 16px;border-radius:4px;font-weight:600">' + e(T.b) + '</a></p>'
    + '<p style="color:#616161;font-size:12px">' + e(T.f) + '</p></div>';
  to.forEach(x => MailApp.sendEmail({to: x, subject: T.s, htmlBody: html, body: T.h + '.\n\n' + (message ? message + '\n\n' : '') + link, replyTo: me}));
  return to.length;
}
