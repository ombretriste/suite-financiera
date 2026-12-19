// Archivo generado por suite/apps-script/build.py: no lo edites a mano (el enrutador está en suite/server.gs).
/**
 * Suite Financiera · una sola aplicación web de Google Apps Script con todas las herramientas.
 *
 * Fuente del enrutador: suite/server.gs. build.py la junta con el código de servidor de las seis apps y escribe
 * apps-script/Code.gs (un único archivo) y apps-script/Index.html (una única página: el portal con las apps dentro).
 *
 *  - Index.html es el portal; cada app va empaquetada dentro y se abre en una ventana interior, sin cambiar de página.
 *  - El código de servidor de cada app está en su propio espacio de nombres (APP_<id>) para que no choquen las funciones
 *    que se llaman igual (browse, saveModel…). Las apps llaman a hubCall(app, función, argumentos), que reparte la llamada.
 *  - Cada app sigue usando su carpeta de Drive de siempre («Escalación de Pagos», «Intereses de Demora»…).
 */
const HUB_NAME = 'Suite Financiera';

// Formulario de los responsables de Gestión de Auditoría (enlaces de los correos de petición).
// La suite se ejecuta con la cuenta de cada usuario (opción A, ver LEEME.md), así que el formulario lo sirve la
// implementación independiente de Gestión de Auditoría: PEGA AQUÍ SU DIRECCIÓN (…/exec) antes de implementar.
// (Solo si cambias a la opción B, «Ejecutar como: yo», puede quedarse vacío: entonces lo sirve la propia suite.)
const AUDIT_FORM_URL = '';

// Almacén en la nube (proyecto suite/store, ver su LEEME.md): PEGA AQUÍ SU DIRECCIÓN (…/exec). Con ella las apps que lo usan
// (de momento Intereses de Demora) guardan solas en la nube y se comparten desde la app; vacío = Google Drive como hasta ahora.
// Implementación para personas de fuera (PEGA AQUÍ SU DIRECCIÓN …/exec): una segunda implementación de este mismo proyecto
// con «Ejecutar como: usuario que accede» y «Quién tiene acceso: cualquier usuario con cuenta de Google». Quien no es el
// propietario de la suite solo puede abrir las apps de EXT_APPS_ (de momento Intereses de Demora, la única que se comparte
// fuera); los enlaces de los correos de compartir de esas apps apuntan aquí. Vacía = no se comparte fuera.
const EXTERNAL_URL = 'https://script.google.com/macros/s/AKfycbwNL3vQLMqdS1zLpgUWjdgkZNQLTWoSxKwpurnmQFgRnY87-hMkTUe3KGMIcKQfwscS4w/exec';
const EXT_APPS_ = ['intereses'];

const SUITE_STORE_URL = 'https://script.google.com/macros/s/AKfycbytU9udhe_8KJvU_dejsmbmE81vtMIZOd7VA3B3iUfx-OqDrN_HtQMkYS0bdA8W7AzG/exec';

// apps de la suite: id → [título de la pestaña, módulo de servidor]
const APPS_ = {
  consolidacion: ['Modelo contable', () => APP_consolidacion],
  escalacion: ['Escalación de Pagos', () => APP_escalacion],
  modelocaja: ['Modelo de caja', () => APP_modelocaja],
  intereses: ['Intereses de Demora', () => APP_intereses],
  calendario: ['Calendario de Auditoría', () => APP_calendario],
  auditoria: ['Gestión de Auditoría', () => APP_auditoria],
  graficos: ['Cuadros y Gráficos', () => APP_graficos],
  flujoscaja: ['Flujos de caja', () => APP_flujoscaja],
  reportecierre: ['Reporte cierre', () => APP_reportecierre],
  interpretacion: ['Modelo interpretación', () => APP_interpretacion]
};
// funciones que usan los responsables desde su formulario (se protegen con la clave personal del enlace, no con la de administrador)
const FORM_FNS_ = ['formData', 'formUpload', 'formSubmit'];

/* ---------- páginas ---------- */
// una sola página para todo: el portal, una app concreta (?app=<id>, p. ej. al abrirla en otra pestaña) o el
// formulario de los responsables de Gestión de Auditoría (?f=…&t=…)
function doGet(e) {
  const p = (e && e.parameter) || {};
  const form = !!p.t;
  if (!form && !allowed_(p.k)) return HtmlService.createHtmlOutput('<div style="font:15px/1.5 -apple-system,Segoe UI,Arial,sans-serif;max-width:560px;margin:60px auto;padding:0 20px">'
    + '<h2 style="font-weight:600">Acceso restringido · Restricted access</h2>'
    + '<p>Usa el enlace de acceso que te han facilitado.<br>Use the access link you were given.</p></div>').setTitle(HUB_NAME);
  const ext = !form && external_(p.k);
  // de fuera: solo la app compartida (la primera de EXT_APPS_ si piden otra), sin portal
  const app = !form && APPS_[p.app] && (!ext || EXT_APPS_.indexOf(p.app) >= 0) ? p.app : ext ? EXT_APPS_[0] : '';
  const cfg = JSON.stringify({url: hubUrl_(), k: p.k || '', app: app, form: form, ext: ext, name: HUB_NAME, doc: app && /^[\w-]{1,40}$/.test(p.doc || '') ? p.doc : '', store: SUITE_STORE_URL || ''}).replace(/</g, '\\u003c');
  const html = HtmlService.createHtmlOutputFromFile('Index').getContent().replace(/<head>/i, '<head>\n<script>window.__HUB=' + cfg + ';</script>');
  return HtmlService.createHtmlOutput(html).setTitle(form ? 'Auditoría' : app ? APPS_[app][0] : HUB_NAME)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}
function hubUrl_() { return ScriptApp.getService().getUrl(); }
// dirección que va en los enlaces del formulario de Gestión de Auditoría
function auditUrl_() { return AUDIT_FORM_URL || hubUrl_(); }

/* ---------- acceso ---------- */
// Con «Ejecutar como: usuario que accede» cada persona entra con su cuenta y siempre tiene acceso (lo limita
// «Quién tiene acceso» de la implementación). Con «Ejecutar como: yo» entran el propietario y quien tenga el enlace
// de administrador (?k=<clave>, el mismo de Gestión de Auditoría: ejecuta enlaceAdministrador() para verlo).
function hubKey_() {
  const pr = PropertiesService.getScriptProperties();
  let k = pr.getProperty('ADMIN_KEY');
  if (!k) { k = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '').slice(0, 8); pr.setProperty('ADMIN_KEY', k); }
  return k;
}
function isOwner_() {
  try { const a = Session.getActiveUser().getEmail(); return !!a && a === Session.getEffectiveUser().getEmail(); } catch (e) { return false; }
}
function allowed_(k) { return isOwner_() || (!!k && k === hubKey_()); }
// ¿es de casa? (propietario o editor del proyecto de la suite: puede abrir el propio script en Drive). Los demás, p. ej. una
// cuenta de Gmail de fuera con un archivo compartido, solo usan las apps de EXT_APPS_. Se recuerda 6 horas.
function scriptOwner_() {
  const c = CacheService.getUserCache(), v = c.get('own'); if (v) return v === '1';
  let ok = false;
  try { ok = !!DriveApp.getFileById(ScriptApp.getScriptId()).getName(); } catch (e) {}
  c.put('own', ok ? '1' : '0', 21600);
  // se guarda el dominio del propietario para reconocer después a sus compañeros
  if (ok) { try { const active = String(Session.getActiveUser().getEmail() || '').toLowerCase(), f = DriveApp.getFileById(ScriptApp.getScriptId()); let owner = ''; try { const o = f.getOwner(); owner = String(o && o.getEmail() || '').toLowerCase(); } catch (e) {} const pr = PropertiesService.getScriptProperties(), saved = pr.getProperty('OWNER_DOMAIN'), d = owner ? (owner === active ? domain_(owner) : '') : (!saved ? domain_(active) : ''); if (d && saved !== d) pr.setProperty('OWNER_DOMAIN', d); } catch (e) {} }
  return ok;
}
// dominios que cuentan como «de casa» además del de la organización del propietario (p. ej. otra empresa del grupo)
const INTERNAL_DOMAINS = [];
const CONSUMER_ = ['gmail.com', 'googlemail.com'];
function domain_(e) { const m = /@([^@\s]+)$/.exec(String(e || '').trim().toLowerCase()); return m ? m[1] : ''; }
// ¿es de la misma organización? (mismo dominio de Google Workspace que el propietario, o uno de INTERNAL_DOMAINS;
// con cuentas de Gmail normales no hay organización: solo cuenta el propietario)
function sameOrg_() {
  let d = ''; try { d = domain_(Session.getActiveUser().getEmail()); } catch (e) {}
  if (!d) return false;
  if (INTERNAL_DOMAINS.indexOf(d) >= 0) return true;
  if (CONSUMER_.indexOf(d) >= 0) return false;
  return d === (PropertiesService.getScriptProperties().getProperty('OWNER_DOMAIN') || '');
}
// sin EXTERNAL_URL no hay acceso de fuera: nadie queda limitado. De fuera = ni de casa ni de la organización
function external_(k) { return !!EXTERNAL_URL && !(k && k === hubKey_()) && !scriptOwner_() && !sameOrg_(); }
// funciones del portal (preferencias, widgets…): solo para el propietario
function hubOnly_(k) { return allowed_(k) && !external_(k); }

// ejecútala desde el editor después de implementar: el registro muestra el enlace de administrador de la suite
function enlaceAdministrador() {
  const u = hubUrl_() + '?k=' + hubKey_();
  Logger.log('Enlace de administrador: ' + u);
  return u;
}
// por si el enlace se ha compartido con quien no debía: crea una clave nueva (el enlace anterior deja de funcionar)
function nuevaClaveAdministrador() {
  PropertiesService.getScriptProperties().deleteProperty('ADMIN_KEY');
  return enlaceAdministrador();
}

/* ---------- llamadas de las apps ---------- */
// todas las páginas llaman aquí: la función fn de la app indicada, con sus argumentos de siempre
function hubCall(app, fn, args, k) {
  const a = APPS_[app];
  if (!a) throw new Error('Aplicación desconocida: ' + app);
  const api = a[1]();
  if (typeof api[fn] !== 'function') throw new Error('Función no disponible: ' + app + '.' + fn);
  if (!(app === 'auditoria' && FORM_FNS_.indexOf(fn) >= 0) && !allowed_(k)) throw new Error('Sin acceso · Not authorised');
  if (EXT_APPS_.indexOf(app) < 0 && !(app === 'auditoria' && FORM_FNS_.indexOf(fn) >= 0) && external_(k)) throw new Error('Sin acceso · Not authorised');
  return api[fn].apply(null, args || []);
}

/* ---------- preferencias del portal (cuenta de cada usuario) ---------- */
// carpeta de la suite en Drive (imagen de fondo y logo)
function hubFolder_() {
  const it = DriveApp.getFoldersByName(HUB_NAME);
  return it.hasNext() ? it.next() : DriveApp.createFolder(HUB_NAME);
}
const ASSETS_ = {bg: 'Fondo del portal', logo: 'Logo del portal'};
function hubLoad(k) {
  if (!hubOnly_(k)) throw new Error('Sin acceso · Not authorised');
  const up = PropertiesService.getUserProperties(), assets = {};
  Object.keys(ASSETS_).forEach(kind => { assets[kind] = up.getProperty('asset_' + kind + '_st') || ''; });
  return {prefs: up.getProperty('prefs') || '', assets: assets, tasks: readChunks_(up, 'tasks')};
}
function hubSavePrefs(json, k) {
  if (!hubOnly_(k)) throw new Error('Sin acceso · Not authorised');
  if (String(json).length > 8500) throw new Error('Preferencias demasiado grandes');
  PropertiesService.getUserProperties().setProperty('prefs', json);
  return true;
}
// La IA usa la configuración personal aunque la persona acceda como usuario externo.
function hubAiConfig(k) { if (!hubOnly_(k)) throw new Error('Sin acceso · Not authorised'); return APP_consolidacion.aiConfig(); }
function hubAiSave(json, k) { if (!hubOnly_(k)) throw new Error('Sin acceso · Not authorised'); return APP_consolidacion.aiSaveConfig(json); }
function hubAiTest(provider, k) { if (!hubOnly_(k)) throw new Error('Sin acceso · Not authorised'); return APP_consolidacion.aiTest(provider); }
function hubAiBrowserKey(provider, k) { if (!hubOnly_(k)) throw new Error('Sin acceso · Not authorised'); return APP_consolidacion.aiBrowserKey(provider); }
// widget de tareas: la lista (JSON) en las propiedades del usuario, troceada porque cada propiedad admite unos 9 KB
function readChunks_(up, key) {
  const n = +(up.getProperty(key + '_n') || 0); let out = '';
  for (let i = 0; i < n; i++) out += up.getProperty(key + '_' + i) || '';
  return out;
}
function hubSaveTasks(json, k) {
  if (!hubOnly_(k)) throw new Error('Sin acceso · Not authorised');
  json = String(json || '');
  if (json.length > 200000) throw new Error('Demasiadas tareas');
  const up = PropertiesService.getUserProperties(), old = +(up.getProperty('tasks_n') || 0), parts = [];
  for (let i = 0; i < json.length; i += 8000) parts.push(json.slice(i, i + 8000));
  const props = {tasks_n: String(parts.length)}; parts.forEach((x, i) => props['tasks_' + i] = x);
  up.setProperties(props);
  for (let i = parts.length; i < old; i++) up.deleteProperty('tasks_' + i);
  return true;
}
// imagen (data URL) guardada como archivo en la carpeta de la suite; '' = quitarla
function hubSaveAsset(kind, dataUrl, k) {
  if (!hubOnly_(k)) throw new Error('Sin acceso · Not authorised');
  if (!ASSETS_[kind]) throw new Error('Tipo no válido');
  const up = PropertiesService.getUserProperties(), old = up.getProperty('asset_' + kind);
  if (old) { try { DriveApp.getFileById(old).setTrashed(true); } catch (e) {} }
  if (!dataUrl) { up.deleteProperty('asset_' + kind); up.deleteProperty('asset_' + kind + '_st'); return ''; }
  const m = /^data:([^;]+);base64,(.*)$/.exec(dataUrl);
  if (!m) throw new Error('Imagen no válida');
  const ext = m[1] === 'image/png' ? '.png' : '.jpg';
  const f = hubFolder_().createFile(Utilities.newBlob(Utilities.base64Decode(m[2]), m[1], ASSETS_[kind] + ext));
  const st = String(Date.now());
  up.setProperty('asset_' + kind, f.getId());
  up.setProperty('asset_' + kind + '_st', st);
  return st;
}
function hubAsset(kind, k) {
  if (!hubOnly_(k)) throw new Error('Sin acceso · Not authorised');
  const up = PropertiesService.getUserProperties(), id = up.getProperty('asset_' + kind);
  if (!id) return null;
  try {
    const b = DriveApp.getFileById(id).getBlob();
    return {stamp: up.getProperty('asset_' + kind + '_st') || '', data: 'data:' + b.getContentType() + ';base64,' + Utilities.base64Encode(b.getBytes())};
  } catch (e) { return null; }
}

/* ---------- widget de cotizaciones (Yahoo Finance, desde el servidor: el navegador no puede pedirlas directamente) ---------- */
// symbols: tickers de Yahoo (AIR.PA, SAN.MC, AAPL…) o de Google (EPA:AIR). Devuelve {SYM: {name, ex, cur, price, prev, t, pts:[[t, cierre]…], open, hi, lo, vol,
//   h52, l52 (máximo y mínimo de 52 semanas), live (mercado abierto)} | {error}}
// widget de agenda: próximas reuniones y eventos del calendario de Google del usuario (la suite se ejecuta con su cuenta).
// days = días que se miran hacia delante; which = 'all' (calendarios visibles) o 'main' (solo el principal)
function hubAgenda(days, which, k) {
  if (!hubOnly_(k)) throw new Error('Sin acceso · Not authorised');
  days = Math.max(1, Math.min(31, +days || 7));
  const now = new Date(), end = new Date(now.getTime() + days * 864e5), out = [];
  let cals = [];
  if (which === 'main') cals = [CalendarApp.getDefaultCalendar()];
  else { cals = CalendarApp.getAllCalendars().filter(c => { try { return !c.isHidden(); } catch (e) { return true; } }); if (!cals.length) cals = [CalendarApp.getDefaultCalendar()]; }
  const VIDEO = /https?:\/\/(?:meet\.google\.com|[\w.-]*zoom\.us|teams\.microsoft\.com|teams\.live\.com|[\w.-]*webex\.com)\/[^\s"'<>)]+/i;
  const dayLink = d => 'https://calendar.google.com/calendar/r/day/' + d.getFullYear() + '/' + (d.getMonth() + 1) + '/' + d.getDate();
  cals.forEach(c => {
    let evs = []; try { evs = c.getEvents(now, end); } catch (e) { return; }
    evs.forEach(ev => {
      try { if (ev.getMyStatus && ev.getMyStatus() === CalendarApp.GuestStatus.NO) return; } catch (e) {}   // rechazadas: no
      const st = ev.getStartTime(), en = ev.getEndTime(), loc = ev.getLocation() || '', desc = ev.getDescription() || '';
      const m = (loc + ' ' + desc).match(VIDEO);
      let link = dayLink(st);
      try { if (!ev.isRecurringEvent()) link = 'https://www.google.com/calendar/event?eid=' + Utilities.base64EncodeWebSafe(ev.getId().split('@')[0] + ' ' + c.getId()).replace(/=+$/, ''); } catch (e) {}
      // para la ventana del evento: descripción (recortada), invitados con su respuesta y organizador
      let guests = []; try { guests = ev.getGuestList(true).slice(0, 40).map(g => ({e: g.getEmail(), n: g.getName() || '', st: String(g.getGuestStatus())})); } catch (e) {}
      let org = ''; try { org = (ev.getCreators() || [])[0] || ''; } catch (e) {}
      let mine = ''; try { mine = ev.getMyStatus ? String(ev.getMyStatus()) : ''; } catch (e) {}
      out.push({t: ev.getTitle() || '', s: st.toISOString(), e: en.toISOString(), all: ev.isAllDayEvent(), loc: VIDEO.test(loc) ? '' : loc.slice(0, 120),
        meet: m ? m[0] : '', cal: c.getName(), col: c.getColor(), link: link, desc: desc.slice(0, 1500), guests: guests, org: org, mine: mine});
    });
  });
  out.sort((a, b) => a.s.localeCompare(b.s));
  return out.slice(0, 60);
}
// widget de correo: los últimos hilos de la bandeja de entrada de Gmail del usuario (solo lectura: no marca nada como leído)
// n = cuántos (1-20). Devuelve {unread, items:[{id (último mensaje), th (hilo), from, subj, date, unread, star, n (mensajes), snip}]}
function hubMail(n, k) {
  if (!hubOnly_(k)) throw new Error('Sin acceso · Not authorised');
  n = Math.max(1, Math.min(20, +n || 10));
  const items = GmailApp.getInboxThreads(0, n).map(t => {
    const ms = t.getMessages(), m = ms[ms.length - 1];
    let snip = ''; try { snip = String(m.getPlainBody() || '').replace(/\s+/g, ' ').trim().slice(0, 160); } catch (e) {}
    return {id: m.getId(), th: t.getId(), from: m.getFrom(), subj: t.getFirstMessageSubject() || '', date: m.getDate().toISOString(),
      unread: t.isUnread(), star: t.hasStarredMessages(), n: ms.length, snip: snip};
  });
  let unread = 0; try { unread = GmailApp.getInboxUnreadCount(); } catch (e) {}
  return {unread: unread, items: items};
}
// un hilo entero para verlo en la suite: [{from, to, cc, date, subj, html, files:[{name, size}]}] (el HTML se recorta a 400 KB por mensaje)
function hubMailMsg(id, k) {
  if (!hubOnly_(k)) throw new Error('Sin acceso · Not authorised');
  const m0 = GmailApp.getMessageById(String(id)); if (!m0) throw new Error('No se encuentra el correo · Message not found');
  const t = m0.getThread();
  return {th: t.getId(), subj: t.getFirstMessageSubject() || '', msgs: t.getMessages().slice(-15).map(m => {
    let html = ''; try { html = m.getBody() || ''; } catch (e) {}
    if (html.length > 400000) html = html.slice(0, 400000);
    let files = []; try { files = m.getAttachments({includeInlineImages: false}).map(a => ({name: a.getName(), size: a.getSize()})); } catch (e) {}
    return {from: m.getFrom(), to: m.getTo(), cc: m.getCc(), date: m.getDate().toISOString(), subj: m.getSubject() || '', html: html, files: files};
  })};
}
function hubQuotes(symbols, k) {
  if (!hubOnly_(k)) throw new Error('Sin acceso · Not authorised');
  const list = (symbols || []).map(s => String(s).trim().toUpperCase()).filter(s => /^[A-Z0-9.:\-^=]{1,24}$/.test(s)).slice(0, 8);
  const cache = CacheService.getScriptCache(), out = {}, todo = [];
  list.forEach(s => { const c = cache.get('q_' + s); if (c) out[s] = JSON.parse(c); else todo.push(s); });
  if (!todo.length) return out;
  // 1.º Yahoo Finance (cotización del día cada 5 minutos). Si la organización no deja a Apps Script conectarse a webs
  // externas («UrlFetch calls … are not permitted by your admin»), se recuerda 6 horas y se usa GOOGLEFINANCE.
  let got = {};
  if (!cache.get('yahoo_blocked')) {
    try { got = quotesYahoo_(todo.filter(s => s.indexOf(':') < 0)); }
    catch (e) { cache.put('yahoo_blocked', '1', 21600); got = {}; }
  }
  const rest = todo.filter(s => !got[s] || got[s].error);
  if (rest.length) Object.assign(got, quotesGF_(rest));
  todo.forEach(s => { out[s] = got[s] || {error: 'Sin datos'}; if (!out[s].error) cache.put('q_' + s, JSON.stringify(out[s]), 120); });
  return out;
}
function quotesYahoo_(syms) {
  const out = {};
  if (!syms.length) return out;
  const res = UrlFetchApp.fetchAll(syms.map(s => ({
    url: 'https://query1.finance.yahoo.com/v8/finance/chart/' + encodeURIComponent(s) + '?range=1d&interval=5m&includePrePost=false',
    headers: {'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36'},
    muteHttpExceptions: true})));
  res.forEach((r, i) => {
    const s = syms[i];
    try {
      const j = JSON.parse(r.getContentText() || '{}'), x = j.chart && j.chart.result && j.chart.result[0];
      if (!x) { out[s] = {error: (j.chart && j.chart.error && j.chart.error.description) || 'Sin datos'}; return; }
      const m = x.meta || {}, ts = x.timestamp || [], q = ((x.indicators || {}).quote || [{}])[0], cl = q.close || [];
      const pts = []; ts.forEach((t, n) => { if (cl[n] != null) pts.push([t, Math.round(cl[n] * 10000) / 10000]); });
      const first = (q.open || []).find(v => v != null), reg = (m.currentTradingPeriod || {}).regular || {}, now = Date.now() / 1000;
      out[s] = {name: m.shortName || m.longName || s, ex: m.fullExchangeName || m.exchangeName || '', cur: m.currency || '',
        price: m.regularMarketPrice, prev: m.chartPreviousClose != null ? m.chartPreviousClose : m.previousClose, t: m.regularMarketTime, pts: pts,
        open: first != null ? first : null, hi: m.regularMarketDayHigh, lo: m.regularMarketDayLow, vol: m.regularMarketVolume,
        h52: m.fiftyTwoWeekHigh, l52: m.fiftyTwoWeekLow, live: !!(reg.start && now >= reg.start && now < reg.end)};
    } catch (e) { out[s] = {error: 'Sin datos'}; }
  });
  return out;
}

// 2.º GOOGLEFINANCE (Google Sheets): servicio de Google, sin conexiones externas. Usa una hoja propia en la carpeta de la
// suite («Suite Financiera · cotizaciones»). Google no deja leer desde Apps Script el histórico de GOOGLEFINANCE, así que el
// gráfico del día se construye con las propias lecturas (un punto cada vez que se consulta, guardado unas horas en caché).
// Los símbolos estilo Yahoo se traducen al formato de Google (AIR.PA → EPA:AIR, SAN.MC → BME:SAN); también vale escribir
// directamente el de Google (EPA:AIR, NASDAQ:AAPL).
const GF_EX_ = {PA: 'EPA', MC: 'BME', DE: 'ETR', F: 'FRA', L: 'LON', AS: 'AMS', MI: 'BIT', SW: 'SWX', BR: 'EBR', LS: 'ELI', HE: 'HEL',
  ST: 'STO', CO: 'CPH', OL: 'OSL', VI: 'VIE', IR: 'ISE', TO: 'TSE', T: 'TYO', HK: 'HKG', AX: 'ASX'};
const GF_EXN_ = {EPA: 'Paris', BME: 'Madrid', ETR: 'Xetra', FRA: 'Frankfurt', LON: 'London', AMS: 'Amsterdam', BIT: 'Milano', SWX: 'SIX Swiss',
  EBR: 'Brussels', ELI: 'Lisboa', HEL: 'Helsinki', STO: 'Stockholm', CPH: 'Copenhagen', OSL: 'Oslo', VIE: 'Wien', ISE: 'Dublin', TSE: 'Toronto',
  TYO: 'Tokyo', HKG: 'Hong Kong', ASX: 'ASX', NASDAQ: 'NASDAQ', NYSE: 'NYSE'};
function gfTicker_(s) {
  if (s.indexOf(':') >= 0) return s;
  const m = /^(.+)\.([A-Z]{1,2})$/.exec(s);
  return m && GF_EX_[m[2]] ? GF_EX_[m[2]] + ':' + m[1] : s;
}
function gfSheet_() {
  const up = PropertiesService.getUserProperties(), id = up.getProperty('gf_sheet');
  if (id) { try { return SpreadsheetApp.openById(id); } catch (e) {} }
  const ss = SpreadsheetApp.create(HUB_NAME + ' · cotizaciones');
  try { DriveApp.getFileById(ss.getId()).moveTo(hubFolder_()); } catch (e) {}
  up.setProperty('gf_sheet', ss.getId());
  return ss;
}
function quotesGF_(syms) {
  const out = {}, A = ['name', 'price', 'priceopen', 'high', 'low', 'volume', 'closeyest', 'high52', 'low52', 'currency', 'tradetime'], ROWS = 1;
  const cache = CacheService.getScriptCache(), day = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyyMMdd');
  const lock = LockService.getUserLock();
  lock.waitLock(20000);
  try {
    const sh = gfSheet_().getSheets()[0];
    sh.clear();
    syms.forEach((s, i) => {
      const t = gfTicker_(s).replace(/[^A-Z0-9.:\-]/g, ''), r = i * ROWS + 1;
      sh.getRange(r, 1, 1, A.length).setFormulas([A.map(a => '=IFERROR(GOOGLEFINANCE("' + t + '","' + a + '"),"")')]);
    });
    let V = null;
    for (let n = 0; n < 2; n++) {   // GOOGLEFINANCE puede tardar un poco en devolver los datos la primera vez
      SpreadsheetApp.flush();
      V = sh.getRange(1, 1, syms.length * ROWS, A.length).getValues();
      if (syms.every((s, i) => V[i * ROWS][1] !== '')) break;
      Utilities.sleep(1500);
    }
    const num = v => typeof v === 'number' && isFinite(v) ? v : null, now = Date.now();
    syms.forEach((s, i) => {
      const r = V[i * ROWS], price = num(r[1]);
      if (price == null) { out[s] = {error: 'Sin datos'}; return; }
      const tt = r[10] instanceof Date ? r[10].getTime() : null, ex = gfTicker_(s).split(':')[0];
      // serie del día: se añade la lectura si el precio ha cambiado o han pasado 5 minutos (máx. 150 puntos, 6 h en caché)
      const key = 'qs_' + day + '_' + s; let pts = [];
      try { pts = JSON.parse(cache.get(key) || '[]'); } catch (e) { pts = []; }
      const ts = Math.round((tt || now) / 1000), last = pts[pts.length - 1];
      if (!last || last[1] !== price || ts - last[0] >= 300) { pts.push([ts, price]); pts = pts.slice(-150); cache.put(key, JSON.stringify(pts), 21600); }
      out[s] = {name: r[0] || s, ex: s.indexOf(':') >= 0 || gfTicker_(s) !== s ? (GF_EXN_[ex] || ex) : '', cur: r[9] || '', price: price, prev: num(r[6]),
        t: tt ? Math.round(tt / 1000) : null, pts: pts, gf: true, open: num(r[2]), hi: num(r[3]), lo: num(r[4]), vol: num(r[5]),
        h52: num(r[7]), l52: num(r[8]), live: !!(tt && now - tt < 20 * 60000)};
    });
  } finally { lock.releaseLock(); }
  return out;
}

/* ---------- francés y alemán en las apps: traducción automática (Google) a partir de su texto en inglés ---------- */
// Las apps están en español e inglés. En francés o alemán se muestran en inglés y el portal pide aquí la traducción de
// cada texto la primera vez; se guarda en Drive (carpeta de la suite, «Traducciones fr.json» / «… de.json») para no
// volver a traducirlo. list: textos en inglés. Devuelve {texto: traducción}.
function hubTranslate(lang, list, k) {
  if (!allowed_(k)) throw new Error('Sin acceso · Not authorised');
  if (['fr', 'de'].indexOf(lang) < 0) throw new Error('Idioma no válido');
  list = (list || []).map(String).filter(s => s && s.length <= 3000).slice(0, 400);
  const name = 'Traducciones ' + lang + '.json', dir = hubFolder_(), it = dir.getFilesByName(name);
  const file = it.hasNext() ? it.next() : null;
  let dict = {};
  if (file) { try { dict = JSON.parse(file.getBlob().getDataAsString('UTF-8')) || {}; } catch (e) { dict = {}; } }
  const todo = list.filter(s => !(s in dict));
  if (todo.length) {
    const plain = todo.filter(s => s.indexOf('\n') < 0 && s.indexOf('<') < 0), html = todo.filter(s => plain.indexOf(s) < 0);
    // textos sencillos: de varios en varios, una línea cada uno (si no vuelven las mismas líneas, uno a uno)
    for (let i = 0; i < plain.length;) {
      const part = []; let len = 0;
      while (i < plain.length && len + plain[i].length < 4000) { part.push(plain[i]); len += plain[i].length + 1; i++; }
      if (!part.length) { part.push(plain[i]); i++; }
      let out = null;
      try { out = LanguageApp.translate(part.join('\n'), 'en', lang).split('\n'); } catch (e) { out = null; }
      if (out && out.length === part.length) part.forEach((s, n) => { dict[s] = out[n].trim() || s; });
      else part.forEach(s => { try { dict[s] = LanguageApp.translate(s, 'en', lang) || s; } catch (e) { /* se reintentará otra vez */ } });
    }
    // textos con etiquetas HTML o varias líneas: uno a uno, conservando las etiquetas
    html.forEach(s => { try { dict[s] = LanguageApp.translate(s, 'en', lang, {contentType: s.indexOf('<') >= 0 ? 'html' : 'text'}) || s; } catch (e) {} });
    const json = JSON.stringify(dict);
    if (file) file.setContent(json); else dir.createFile(name, json, 'application/json');
  }
  const res = {};
  list.forEach(s => { if (s in dict) res[s] = dict[s]; });
  return res;
}


/* ======================================================================================================
 * Modelo contable · servidor (de consolidacion/apps-script/Code.gs)
 * ====================================================================================================== */
const APP_consolidacion = (function () {
  /**
   * Modelo contable (Accounting model) · aplicación web de Google Apps Script.
   * Sirve la app (Index.html) y le da acceso a una carpeta de Google Drive, donde se guardan los programas (.json)
   * y las exportaciones (Excel, PowerPoint, CSV).
   */
  const FOLDER_NAME = 'Accounting model';   // nombre de la carpeta de Drive: no se cambia (ahí están los modelos guardados)
  // Para que todo el equipo trabaje en la misma carpeta (por ejemplo, en una Unidad compartida), pega aquí su ID:
  // es la parte final de la dirección de la carpeta en Drive (…/folders/<ID>). Vacío = carpeta «Accounting model» en el Drive de cada usuario.
  const FOLDER_ID = '';

  function doGet() {
    return HtmlService.createHtmlOutputFromFile('Index')
      .setTitle('Modelo contable')
      .addMetaTag('viewport', 'width=device-width, initial-scale=1');
  }

  // carpeta de la app (la indicada en FOLDER_ID o, si no, una con su nombre que se crea la primera vez)
  function folder_() {
    if (FOLDER_ID) return DriveApp.getFolderById(FOLDER_ID);
    const it = DriveApp.getFoldersByName(FOLDER_NAME);
    return it.hasNext() ? it.next() : DriveApp.createFolder(FOLDER_NAME);
  }
  const stamp_ = f => f.getLastUpdated().toISOString();

  // programas guardados (.json), los más recientes primero
  function listModels() {
    const out = [], it = folder_().getFiles();
    while (it.hasNext()) {
      const f = it.next();
      if (/\.json$/i.test(f.getName())) out.push({id: f.getId(), name: f.getName(), updated: stamp_(f)});
    }
    return out.sort((a, b) => b.updated.localeCompare(a.updated));
  }

  // navegador de carpetas para «Guardar como…» y «Abrir»: id '' = carpeta de la aplicación, 'root' = Mi unidad,
  // 'shared' = Compartido conmigo, o el id de una carpeta. Devuelve la ruta, las subcarpetas y los programas (.json)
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

  // guarda el programa. Si ya tiene archivo lo sobrescribe, salvo que otra persona lo haya guardado después de que
  // este usuario lo abriera (expected = fecha de modificación que conocía): entonces avisa sin guardar.
  // Los archivos nuevos se crean en folderId («Guardar como…») o, si no se indica, en la carpeta de la aplicación.
  function saveModel(name, content, id, expected, folderId, keepVer) {
    name = /\.json$/i.test(name) ? name : name + '.json';
    const lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      if (id) {
        let f = null;
        try { f = DriveApp.getFileById(id); } catch (e) { f = null; }   // el archivo ya no existe: se crea otro
        if (f && !f.isTrashed()) {
          if (expected && stamp_(f) !== expected) return {conflict: true, id: id, name: f.getName(), updated: stamp_(f)};
          if (!canEdit_(id)) return {readonly: true, id: id, name: f.getName()};   // compartido solo para ver: no se toca
          f.setContent(content);
          if (f.getName() !== name) f.setName(name);
          f = DriveApp.getFileById(id);
          if (keepVer) keepVersion_(id, name, content);
          return {id: id, name: f.getName(), updated: stamp_(f)};
        }
      }
      const dest = folderById_(folderId);
      const f = dest.createFile(name, content, 'application/json');
      if (keepVer) keepVersion_(f.getId(), name, content);
      return {id: f.getId(), name: f.getName(), updated: stamp_(f), folder: dest.getId()};
    } finally {
      lock.releaseLock();
    }
  }

  // exportaciones (Excel, PowerPoint, CSV…): llegan en base64 y se guardan en la carpeta
  function saveFile(name, base64, mime) {
    const blob = Utilities.newBlob(Utilities.base64Decode(base64), mime, name);
    return folder_().createFile(blob).getUrl();
  }

  // borrador de Gmail con el correo de solicitud de facturación (no se envía)
  // atts: archivos de la información del cobro, guardados en Drive ({fid}) o dentro del programa ({name, type, b64})
  function createDraft(to, cc, subject, body, atts) {
    const opt = {};
    if (cc) opt.cc = cc;
    if (atts && atts.length) opt.attachments = atts.map(a => a.fid ? DriveApp.getFileById(a.fid).getBlob()
      : Utilities.newBlob(Utilities.base64Decode(a.b64), a.type || 'application/octet-stream', a.name));
    GmailApp.createDraft(to || '', subject || '', body || '', opt);
    return 'https://mail.google.com/mail/u/0/#drafts';
  }

  // envío directo (informe de costes reportados): mismos adjuntos que el borrador
  function sendMail(to, cc, subject, body, atts) {
    if (!to) throw new Error('Falta el destinatario');
    const opt = {};
    if (cc) opt.cc = cc;
    if (atts && atts.length) opt.attachments = atts.map(a => a.fid ? DriveApp.getFileById(a.fid).getBlob()
      : Utilities.newBlob(Utilities.base64Decode(a.b64), a.type || 'application/octet-stream', a.name));
    GmailApp.sendEmail(to, subject || '', body || '', opt);
    return 'https://mail.google.com/mail/u/0/#sent';
  }

  // archivos adjuntos a un cobro (hitos alcanzados…): subcarpeta «Adjuntos» de la carpeta de la aplicación
  function saveAttachment(name, base64, mime, sub) {
    const root = folder_(), it = root.getFoldersByName('Adjuntos'), dir = it.hasNext() ? it.next() : root.createFolder('Adjuntos');
    let dest = dir;
    (Array.isArray(sub) ? sub : []).forEach(n => { n = String(n || '').replace(/[\\/]/g, '').trim(); if (n) { const folders = dest.getFoldersByName(n); dest = folders.hasNext() ? folders.next() : dest.createFolder(n); } });
    const f = dest.createFile(Utilities.newBlob(Utilities.base64Decode(base64), mime || 'application/octet-stream', name));
    return {id: f.getId(), url: f.getUrl(), folderUrl: dest.getUrl()};
  }

  // ---------- carpeta de lecturas de Eurostat de cada escalación ----------
  const READING_RE_ = /\.(xlsx|xls|csv|tsv|txt)$/i;
  // archivos de lecturas de una carpeta y de todas sus subcarpetas (Excel, CSV u hojas de cálculo de Google),
  // los más antiguos primero; el nombre lleva la ruta dentro de la carpeta (p. ej. «2024/feb.xlsx»)
  function listReadings(folderId) {
    const root = DriveApp.getFolderById(folderId), out = [], seen = {};
    const walk = (f, path, depth) => {
      if (depth > 10 || seen[f.getId()]) return;   // límite de profundidad y protección ante carpetas repetidas
      seen[f.getId()] = true;
      const it = f.getFiles();
      while (it.hasNext() && out.length < 1000) {
        const x = it.next();
        if (x.isTrashed()) continue;
        if (READING_RE_.test(x.getName()) || x.getMimeType() === MimeType.GOOGLE_SHEETS)
          out.push({id: x.getId(), name: path + x.getName(), mime: x.getMimeType(), updated: stamp_(x)});
      }
      const sub = f.getFolders();
      while (sub.hasNext() && out.length < 1000) { const d = sub.next(); if (!d.isTrashed()) walk(d, path + d.getName() + '/', depth + 1); }
    };
    walk(root, '', 0);
    return {name: root.getName(), files: out.sort((a, b) => a.updated.localeCompare(b.updated))};
  }
  // contenido de varios archivos en base64 (las hojas de Google se exportan a .xlsx)
  function getReadings(ids) {
    return ids.map(id => {
      try {
        const f = DriveApp.getFileById(id);
        let blob;
        if (f.getMimeType() === MimeType.GOOGLE_SHEETS) {
          blob = UrlFetchApp.fetch('https://docs.google.com/spreadsheets/d/' + id + '/export?format=xlsx',
            {headers: {Authorization: 'Bearer ' + ScriptApp.getOAuthToken()}}).getBlob();
        } else blob = f.getBlob();
        return {id: id, name: f.getName(), updated: stamp_(f), b64: Utilities.base64Encode(blob.getBytes())};
      } catch (e) { return {id: id, error: e.message}; }
    });
  }

  // ---------- versiones de los modelos ----------
  // carpeta «Versiones» de la aplicación con una subcarpeta por modelo (con el id de su archivo como nombre y su nombre en la descripción)
  const VERSIONS_ = 10;
  function verFolder_(id, create) {
    const root = folder_(), it = root.getFoldersByName('Versiones');
    const vf = it.hasNext() ? it.next() : create ? root.createFolder('Versiones') : null;
    if (!vf) return null;
    const sub = vf.getFoldersByName(id);
    return sub.hasNext() ? sub.next() : create ? vf.createFolder(id) : null;
  }
  function versionFiles_(d) {
    const out = [], it = d.getFiles();
    while (it.hasNext()) { const f = it.next(); if (!f.isTrashed()) out.push(f); }
    return out.sort((a, b) => b.getDateCreated() - a.getDateCreated());
  }
  // copia del contenido recién guardado; las más antiguas que las 10 últimas van a la papelera
  function keepVersion_(id, name, content) {
    const d = verFolder_(id, true), ts = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH.mm.ss');
    d.setDescription(name);
    d.createFile(name.replace(/\.json$/i, '') + ' · ' + ts + '.json', content, 'application/json');
    versionFiles_(d).slice(VERSIONS_).forEach(f => f.setTrashed(true));
  }
  // versiones guardadas de un modelo, la más reciente primero (at = fecha de guardado; name = nombre del modelo dentro del archivo)
  function listVersions(id) {
    const d = verFolder_(id, false);
    if (!d) return [];
    return versionFiles_(d).slice(0, VERSIONS_).map(f => {
      let name = '';
      try { name = JSON.parse(f.getBlob().getDataAsString('UTF-8')).name || ''; } catch (e) {}
      return {id: f.getId(), at: f.getDateCreated().toISOString(), size: f.getSize(), name: name};
    });
  }
  function loadVersion(vid) {
    const f = DriveApp.getFileById(vid);
    return {content: f.getBlob().getDataAsString('UTF-8'), at: f.getDateCreated().toISOString()};
  }

  // exporta a Hojas de cálculo (target 'sheets', a partir de un .xlsx) o a Presentaciones (target 'slides', a partir de un .pptx):
  // sube el archivo a la carpeta pidiendo a Drive que lo convierta al formato de Google, y devuelve su dirección
  function saveConverted(name, base64, mime, target) {
    const gm = target === 'slides' ? 'application/vnd.google-apps.presentation' : 'application/vnd.google-apps.spreadsheet';
    const meta = {name: name, mimeType: gm, parents: [folder_().getId()]};
    const b = 'suite-panel-' + Utilities.getUuid();
    const pre = '--' + b + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + JSON.stringify(meta) + '\r\n--' + b + '\r\nContent-Type: ' + mime + '\r\n\r\n';
    const payload = Utilities.newBlob(pre).getBytes().concat(Utilities.base64Decode(base64)).concat(Utilities.newBlob('\r\n--' + b + '--').getBytes());
    const res = UrlFetchApp.fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id,webViewLink', {
      method: 'post', contentType: 'multipart/related; boundary=' + b, payload: payload,
      headers: {Authorization: 'Bearer ' + ScriptApp.getOAuthToken()}, muteHttpExceptions: true});
    const out = JSON.parse(res.getContentText() || '{}');
    if (res.getResponseCode() >= 300 || !out.id) throw new Error((out.error && out.error.message) || 'Drive no ha podido convertir el archivo (' + res.getResponseCode() + ')');
    return out.webViewLink || 'https://drive.google.com/open?id=' + out.id;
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

  // Prompt de comentarios IA de esta app.
  function prompt_(data,lang){ return (lang==='en'?'You are a financial controller analyst for a construction programme with a completion percentage. Write concise, professional monthly closing comments for management: one summary paragraph followed by 4–8 bullets beginning "- ". Highlight the most relevant changes, with formatted figures and percentages, probable causes only when supported by the data, and alerts or risks. Never invent facts. Plain text only, no markdown except the requested hyphen bullets. Respond in English.':'Eres analista financiero/controller de un programa de construcción con grado de avance. Redacta comentarios de cierre mensual concisos y profesionales para la dirección: un párrafo de resumen seguido de 4–8 viñetas que empiecen por «- ». Destaca las variaciones más relevantes, con cifras formateadas y porcentajes, causas probables solo si se deducen de los datos, y alertas o riesgos. No inventes datos. Texto plano, sin markdown salvo las viñetas solicitadas. Responde en español.'); }
  // ---------- almacén en la nube de la Suite Financiera (suite/store, ver su LEEME.md) ----------
  // Con su dirección, la app guarda sola en la nube, pregunta qué archivo abrir y comparte con aviso por correo; vacía = Google Drive.
  // (Dentro de la suite manda SUITE_STORE_URL de suite/server.gs.)
  const STORE_URL = 'https://script.google.com/macros/s/AKfycbytU9udhe_8KJvU_dejsmbmE81vtMIZOd7VA3B3iUfx-OqDrN_HtQMkYS0bdA8W7AzG/exec';
  function storeUrl() { return (typeof SUITE_STORE_URL !== 'undefined' && SUITE_STORE_URL) || STORE_URL || ''; }
  // dirección para abrir un archivo de la nube: la de la suite (?app=consolidacion&doc=…) o la de esta app (?doc=…)
  function docLink_(id) {
    const base = typeof hubUrl_ === 'function' ? hubUrl_() + '?app=consolidacion&' : ScriptApp.getService().getUrl() + '?';
    return base + 'doc=' + encodeURIComponent(id);
  }
  // aviso por correo al compartir: lo envía la cuenta de quien comparte, con el enlace al archivo
  function shareMail(to, name, id, role, message, lang) {
    to = (Array.isArray(to) ? to : String(to || '').split(/[,;\s]+/)).map(x => String(x).trim()).filter(x => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x));
    if (!to.length) return 0;
    const en = lang && lang !== 'es', me = Session.getActiveUser().getEmail(), link = docLink_(id), app = en ? 'Accounting model' : 'Modelo contable';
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

  function aiPrompt(payload,lang){const d=typeof payload==='string'?JSON.parse(payload):payload;return {system:prompt_(d,lang),user:'Resumen JSON del cierre:\n'+JSON.stringify(d)};}
  /* @@ai-start */
  /* Configuración y llamadas comunes de IA. */
  function aiCfg_(){const up=PropertiesService.getUserProperties();let c={};try{c=JSON.parse(up.getProperty('ai_cfg')||'{}')||{};}catch(e){}c.p=c.p||{};return c;}
  function aiConfig(){const c=aiCfg_(),sp=PropertiesService.getScriptProperties(),sk=sp.getProperty('GEMINI_API_KEY')||'',p={};['gemini','daisei'].forEach(k=>{const x=c.p[k]||{},own=!!x.key,via=x.via==='browser'?'browser':'server';p[k]={name:x.name||(k==='gemini'?'Gemini':'Daisei'),url:x.url||(k==='gemini'?'https://generativelanguage.googleapis.com':''),model:x.model||'',auth:x.auth||'bearer',via,hasOwnKey:own,hasKey:!!(own||(k==='gemini'&&sk&&via==='server')),keyTail:own?String(x.key).slice(-4):''};});return {def:c.def==='daisei'?'daisei':'gemini',p,ready:{gemini:!!(p.gemini.via==='browser'?p.gemini.hasOwnKey:p.gemini.hasKey),daisei:!!(p.daisei.url&&(p.daisei.via==='browser'?p.daisei.hasOwnKey:p.daisei.hasKey))}};}
  function aiSaveConfig(cfgJson){const n=typeof cfgJson==='string'?JSON.parse(cfgJson):cfgJson,c=aiCfg_();c.def=n.def==='daisei'?'daisei':'gemini';['gemini','daisei'].forEach(k=>{const x=n.p&&n.p[k]||{},old=c.p[k]||{},y=Object.assign({},old,x);if(x.key==='-')delete y.key;else if(!x.key)y.key=old.key||'';y.auth=['bearer','api-key','x-api-key'].includes(y.auth)?y.auth:'bearer';y.via=y.via==='browser'?'browser':'server';if(k==='daisei'&&y.url&&!/^https:\/\//i.test(y.url))throw new Error('La URL de Daisei debe empezar por https://');c.p[k]=y;});PropertiesService.getUserProperties().setProperty('ai_cfg',JSON.stringify(c));return aiConfig();}
  function aiBrowserKey(provider){const c=aiCfg_(),x=c.p[provider]||{};if(x.via!=='browser')throw new Error('Este proveedor está configurado para llamarse desde el servidor');if(!x.key)throw new Error('No hay clave propia configurada para este proveedor');return x.key;}
  function aiChat(provider,system,user,opts){opts=opts||{};const c=aiCfg_(),name=provider||c.def,x=c.p[name]||{},sp=PropertiesService.getScriptProperties(),key=x.key||(name==='gemini'?sp.getProperty('GEMINI_API_KEY'):'');if(!key)throw new Error('Falta la clave de '+(x.name||name)+'. Configúrala en ⋯ › Configurar IA… (o en la Suite: menú › Inteligencia artificial…).');if(x.via==='browser')throw new Error('Este proveedor está configurado para llamarse desde el navegador');let r,code,body,o={};if(name==='daisei'){const h={};h[x.auth==='api-key'?'api-key':x.auth==='x-api-key'?'x-api-key':'Authorization']=x.auth==='api-key'||x.auth==='x-api-key'?key:'Bearer '+key;try{r=UrlFetchApp.fetch(x.url,{method:'post',contentType:'application/json',headers:h,payload:JSON.stringify({model:x.model||undefined,messages:[{role:'system',content:system},{role:'user',content:user}],temperature:.3,max_tokens:4000}),muteHttpExceptions:true});}catch(e){throw new Error(String(e.message||e).replaceAll(key,'[oculta]'));}code=r.getResponseCode();body=r.getContentText()||'';try{o=JSON.parse(body);}catch(e){}if(code>=300)throw new Error('Daisei devolvió '+code+': '+String(o.error&&o.error.message||body.slice(0,300)).replaceAll(key,'[oculta]'));const z=o.choices&&o.choices[0]||{},text=z.message&&z.message.content||z.text||o.output_text||o.text||o.response||o.content||'';if(!text)throw new Error('Daisei devolvió una respuesta vacía');return {text:String(text).trim(),provider:name,model:x.model||''};}
  const model=String(x.model||sp.getProperty('GEMINI_MODEL')||'gemini-2.5-flash').replace(/^models\//,''),api='https://generativelanguage.googleapis.com/v1beta/models/',cache=CacheService.getScriptCache(),cands=[x.model||sp.getProperty('GEMINI_MODEL'),cache.get('gemini_ok_model'),'gemini-2.5-flash','gemini-flash-latest','gemini-2.5-flash-lite','gemini-flash-lite-latest','gemini-2.0-flash','gemini-2.0-flash-lite'].filter(Boolean).map(m=>String(m).replace(/^models\//,''));let used='',res=null,noQuota=[];for(let i=0,calls=0;calls<10&&i<cands.length;i++){const m=cands[i];if(cands.indexOf(m)!==i)continue;calls++;r=UrlFetchApp.fetch(api+encodeURIComponent(m)+':generateContent',{method:'post',contentType:'application/json',headers:{'x-goog-api-key':key},payload:JSON.stringify({systemInstruction:{parts:[{text:system}]},contents:[{role:'user',parts:[...(opts.files||[]).map(f=>({inlineData:{mimeType:f.mime,data:f.b64}})),{text:user}]}],generationConfig:{temperature:.3,...(opts.think&&/^gemini-(2\.5|[3-9])/.test(m)?{maxOutputTokens:32768,thinkingConfig:/^gemini-2\.5/.test(m)?{thinkingBudget:Math.min(24576,Math.max(1024,+opts.budget||8192))}:{thinkingLevel:(+opts.budget||8192)>=8192?'high':'low'}}:{maxOutputTokens:8192,...(/^gemini-2\.5/.test(m)?{thinkingConfig:{thinkingBudget:0}}:/^gemini-[3-9]/.test(m)?{thinkingConfig:{thinkingLevel:'low'}}:{})})}}),muteHttpExceptions:true});code=r.getResponseCode();body=r.getContentText()||'';used=m;res=r;if(!(code===404||(code===429&&/limit:\s*0\b/.test(body))||(code===400&&/not (found|supported)/i.test(body))||(code===400&&opts.think&&/think|token/i.test(body))))break;if(code===429)noQuota.push(m);}if(res&&res.getResponseCode()<300)cache.put('gemini_ok_model',used,21600);if(res&&noQuota.length&&res.getResponseCode()===429&&/limit:\s*0\b/.test(res.getContentText()||''))throw new Error('Tu clave de Gemini no tiene cuota gratuita para los modelos disponibles.');code=res.getResponseCode();body=res.getContentText()||'';try{o=JSON.parse(body);}catch(e){}if(code>=300)throw new Error('Gemini no pudo generar la respuesta ('+code+'): '+(code===400&&opts.think&&/think|token/i.test(body)?'el modelo no admite «Pensar más» con estos límites; desmárcalo y vuelve a pedirlo. ':'')+String(o.error&&o.error.message||'error del servicio').replaceAll(key,'[oculta]'));const cand=o.candidates&&o.candidates[0],text=cand&&cand.content&&cand.content.parts&&cand.content.parts.map(p=>p.text||'').join('').trim();if(!text)throw new Error('Gemini devolvió una respuesta vacía');return {text,provider:name,model:used||model};}
  function aiTest(provider){const p=aiConfig().p[provider];if(p.via==='browser')return true;return aiChat(provider,'Responde solo: OK','Prueba de conexión',{test:true});}
  /* @@ai-end */

  return {listModels: listModels, browse: browse, loadModel: loadModel, saveModel: saveModel, saveFile: saveFile, createDraft: createDraft, sendMail: sendMail, saveAttachment: saveAttachment, listReadings: listReadings, getReadings: getReadings, listVersions: listVersions, loadVersion: loadVersion, saveConverted: saveConverted, translateTexts: translateTexts, storeUrl: storeUrl, shareMail: shareMail, aiPrompt: aiPrompt, aiConfig: aiConfig, aiSaveConfig: aiSaveConfig, aiBrowserKey: aiBrowserKey, aiChat: aiChat, aiTest: aiTest};
})();


/* ======================================================================================================
 * Escalación de Pagos · servidor (de escalacion/apps-script/Code.gs)
 * ====================================================================================================== */
const APP_escalacion = (function () {
  /**
   * Escalación de Pagos · aplicación web de Google Apps Script.
   * Sirve la app (Index.html) y le da acceso a Google Drive (modelos .json y exportaciones Excel)
   * y a Gmail (borradores de solicitud de facturación).
   */
  const FOLDER_NAME = 'Escalación de Pagos';
  // Para que todo el equipo trabaje en la misma carpeta (por ejemplo, en una Unidad compartida), pega aquí su ID:
  // es la parte final de la dirección de la carpeta en Drive (…/folders/<ID>). Vacío = carpeta «Escalación de Pagos» en el Drive de cada usuario.
  const FOLDER_ID = '';

  function doGet() {
    return HtmlService.createHtmlOutputFromFile('Index')
      .setTitle('Escalación de Pagos')
      .addMetaTag('viewport', 'width=device-width, initial-scale=1');
  }

  // carpeta de la app (la indicada en FOLDER_ID o, si no, una con su nombre que se crea la primera vez)
  function folder_() {
    if (FOLDER_ID) return DriveApp.getFolderById(FOLDER_ID);
    const it = DriveApp.getFoldersByName(FOLDER_NAME);
    return it.hasNext() ? it.next() : DriveApp.createFolder(FOLDER_NAME);
  }
  const stamp_ = f => f.getLastUpdated().toISOString();

  // modelos guardados (.json), los más recientes primero
  function listModels() {
    const out = [], it = folder_().getFiles();
    while (it.hasNext()) {
      const f = it.next();
      if (/\.json$/i.test(f.getName())) out.push({id: f.getId(), name: f.getName(), updated: stamp_(f)});
    }
    return out.sort((a, b) => b.updated.localeCompare(a.updated));
  }

  // navegador de carpetas para «Guardar como…» y «Abrir»: id '' = carpeta de la aplicación, 'root' = Mi unidad,
  // 'shared' = Compartido conmigo, o el id de una carpeta. Devuelve la ruta, las subcarpetas y los modelos (.json)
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

  // guarda el modelo. Si ya tiene archivo lo sobrescribe, salvo que otra persona lo haya guardado después de que
  // este usuario lo abriera (expected = fecha de modificación que conocía): entonces avisa sin guardar.
  // Los archivos nuevos se crean en folderId («Guardar como…») o, si no se indica, en la carpeta de la aplicación.
  // keepVer: además se guarda una copia en la carpeta «Versiones» (se conservan las 10 últimas de cada modelo).
  function saveModel(name, content, id, expected, folderId, keepVer) {
    name = /\.json$/i.test(name) ? name : name + '.json';
    const lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      if (id) {
        let f = null;
        try { f = DriveApp.getFileById(id); } catch (e) { f = null; }   // el archivo ya no existe: se crea otro
        if (f && !f.isTrashed()) {
          if (expected && stamp_(f) !== expected) return {conflict: true, id: id, name: f.getName(), updated: stamp_(f)};
          if (!canEdit_(id)) return {readonly: true, id: id, name: f.getName()};   // compartido solo para ver: no se toca
          f.setContent(content);
          if (f.getName() !== name) f.setName(name);
          f = DriveApp.getFileById(id);
          if (keepVer) keepVersion_(id, name, content);
          return {id: id, name: f.getName(), updated: stamp_(f)};
        }
      }
      const dest = folderById_(folderId);
      const f = dest.createFile(name, content, 'application/json');
      if (keepVer) keepVersion_(f.getId(), name, content);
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

  // borrador de Gmail con el correo de solicitud de facturación (no se envía)
  // atts: archivos de la información del cobro o pago, guardados en Drive ({fid}) o dentro del modelo ({name, type, b64})
  function createDraft(to, cc, subject, body, atts) {
    const opt = {};
    if (cc) opt.cc = cc;
    if (atts && atts.length) opt.attachments = atts.map(a => a.fid ? DriveApp.getFileById(a.fid).getBlob()
      : Utilities.newBlob(Utilities.base64Decode(a.b64), a.type || 'application/octet-stream', a.name));
    GmailApp.createDraft(to || '', subject || '', body || '', opt);
    return 'https://mail.google.com/mail/u/0/#drafts';
  }

  // archivos adjuntos a un cobro o pago (hitos alcanzados…): subcarpeta «Adjuntos» de la carpeta de la aplicación
  function saveAttachment(name, base64, mime) {
    const root = folder_(), it = root.getFoldersByName('Adjuntos'), dir = it.hasNext() ? it.next() : root.createFolder('Adjuntos');
    const f = dir.createFile(Utilities.newBlob(Utilities.base64Decode(base64), mime || 'application/octet-stream', name));
    return {id: f.getId(), url: f.getUrl()};
  }

  // ---------- carpeta de lecturas de Eurostat de cada escalación ----------
  const READING_RE_ = /\.(xlsx|xls|csv|tsv|txt)$/i;
  // archivos de lecturas de una carpeta y de todas sus subcarpetas (Excel, CSV u hojas de cálculo de Google),
  // los más antiguos primero; el nombre lleva la ruta dentro de la carpeta (p. ej. «2024/feb.xlsx»)
  function listReadings(folderId) {
    const root = DriveApp.getFolderById(folderId), out = [], seen = {};
    const walk = (f, path, depth) => {
      if (depth > 10 || seen[f.getId()]) return;   // límite de profundidad y protección ante carpetas repetidas
      seen[f.getId()] = true;
      const it = f.getFiles();
      while (it.hasNext() && out.length < 1000) {
        const x = it.next();
        if (x.isTrashed()) continue;
        if (READING_RE_.test(x.getName()) || x.getMimeType() === MimeType.GOOGLE_SHEETS)
          out.push({id: x.getId(), name: path + x.getName(), mime: x.getMimeType(), updated: stamp_(x)});
      }
      const sub = f.getFolders();
      while (sub.hasNext() && out.length < 1000) { const d = sub.next(); if (!d.isTrashed()) walk(d, path + d.getName() + '/', depth + 1); }
    };
    walk(root, '', 0);
    return {name: root.getName(), files: out.sort((a, b) => a.updated.localeCompare(b.updated))};
  }
  // contenido de varios archivos en base64 (las hojas de Google se exportan a .xlsx)
  function getReadings(ids) {
    return ids.map(id => {
      try {
        const f = DriveApp.getFileById(id);
        let blob;
        if (f.getMimeType() === MimeType.GOOGLE_SHEETS) {
          blob = UrlFetchApp.fetch('https://docs.google.com/spreadsheets/d/' + id + '/export?format=xlsx',
            {headers: {Authorization: 'Bearer ' + ScriptApp.getOAuthToken()}}).getBlob();
        } else blob = f.getBlob();
        return {id: id, name: f.getName(), updated: stamp_(f), b64: Utilities.base64Encode(blob.getBytes())};
      } catch (e) { return {id: id, error: e.message}; }
    });
  }

  // ---------- versiones de los modelos ----------
  // carpeta «Versiones» de la aplicación con una subcarpeta por modelo (con el id de su archivo como nombre y su nombre en la descripción)
  const VERSIONS_ = 10;
  function verFolder_(id, create) {
    const root = folder_(), it = root.getFoldersByName('Versiones');
    const vf = it.hasNext() ? it.next() : create ? root.createFolder('Versiones') : null;
    if (!vf) return null;
    const sub = vf.getFoldersByName(id);
    return sub.hasNext() ? sub.next() : create ? vf.createFolder(id) : null;
  }
  function versionFiles_(d) {
    const out = [], it = d.getFiles();
    while (it.hasNext()) { const f = it.next(); if (!f.isTrashed()) out.push(f); }
    return out.sort((a, b) => b.getDateCreated() - a.getDateCreated());
  }
  // copia del contenido recién guardado; las más antiguas que las 10 últimas van a la papelera
  function keepVersion_(id, name, content) {
    const d = verFolder_(id, true), ts = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH.mm.ss');
    d.setDescription(name);
    d.createFile(name.replace(/\.json$/i, '') + ' · ' + ts + '.json', content, 'application/json');
    versionFiles_(d).slice(VERSIONS_).forEach(f => f.setTrashed(true));
  }
  // versiones guardadas de un modelo, la más reciente primero (at = fecha de guardado; name = nombre del modelo dentro del archivo)
  function listVersions(id) {
    const d = verFolder_(id, false);
    if (!d) return [];
    return versionFiles_(d).slice(0, VERSIONS_).map(f => {
      let name = '';
      try { name = JSON.parse(f.getBlob().getDataAsString('UTF-8')).name || ''; } catch (e) {}
      return {id: f.getId(), at: f.getDateCreated().toISOString(), size: f.getSize(), name: name};
    });
  }
  function loadVersion(vid) {
    const f = DriveApp.getFileById(vid);
    return {content: f.getBlob().getDataAsString('UTF-8'), at: f.getDateCreated().toISOString()};
  }

  // exporta a Hojas de cálculo (target 'sheets', a partir de un .xlsx) o a Presentaciones (target 'slides', a partir de un .pptx):
  // sube el archivo a la carpeta pidiendo a Drive que lo convierta al formato de Google, y devuelve su dirección
  function saveConverted(name, base64, mime, target) {
    const gm = target === 'slides' ? 'application/vnd.google-apps.presentation' : 'application/vnd.google-apps.spreadsheet';
    const meta = {name: name, mimeType: gm, parents: [folder_().getId()]};
    const b = 'suite-panel-' + Utilities.getUuid();
    const pre = '--' + b + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + JSON.stringify(meta) + '\r\n--' + b + '\r\nContent-Type: ' + mime + '\r\n\r\n';
    const payload = Utilities.newBlob(pre).getBytes().concat(Utilities.base64Decode(base64)).concat(Utilities.newBlob('\r\n--' + b + '--').getBytes());
    const res = UrlFetchApp.fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id,webViewLink', {
      method: 'post', contentType: 'multipart/related; boundary=' + b, payload: payload,
      headers: {Authorization: 'Bearer ' + ScriptApp.getOAuthToken()}, muteHttpExceptions: true});
    const out = JSON.parse(res.getContentText() || '{}');
    if (res.getResponseCode() >= 300 || !out.id) throw new Error((out.error && out.error.message) || 'Drive no ha podido convertir el archivo (' + res.getResponseCode() + ')');
    return out.webViewLink || 'https://drive.google.com/open?id=' + out.id;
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
  // dirección para abrir un archivo de la nube: la de la suite (?app=escalacion&doc=…) o la de esta app (?doc=…)
  function docLink_(id) {
    const base = typeof hubUrl_ === 'function' ? hubUrl_() + '?app=escalacion&' : ScriptApp.getService().getUrl() + '?';
    return base + 'doc=' + encodeURIComponent(id);
  }
  // aviso por correo al compartir: lo envía la cuenta de quien comparte, con el enlace al archivo
  function shareMail(to, name, id, role, message, lang) {
    to = (Array.isArray(to) ? to : String(to || '').split(/[,;\s]+/)).map(x => String(x).trim()).filter(x => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x));
    if (!to.length) return 0;
    const en = lang && lang !== 'es', me = Session.getActiveUser().getEmail(), link = docLink_(id), app = en ? 'Payment Escalation' : 'Escalación de Pagos';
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

  /* @@ai-start */
  /* Configuración y llamadas comunes de IA. */
  function aiCfg_(){const up=PropertiesService.getUserProperties();let c={};try{c=JSON.parse(up.getProperty('ai_cfg')||'{}')||{};}catch(e){}c.p=c.p||{};return c;}
  function aiConfig(){const c=aiCfg_(),sp=PropertiesService.getScriptProperties(),sk=sp.getProperty('GEMINI_API_KEY')||'',p={};['gemini','daisei'].forEach(k=>{const x=c.p[k]||{},own=!!x.key,via=x.via==='browser'?'browser':'server';p[k]={name:x.name||(k==='gemini'?'Gemini':'Daisei'),url:x.url||(k==='gemini'?'https://generativelanguage.googleapis.com':''),model:x.model||'',auth:x.auth||'bearer',via,hasOwnKey:own,hasKey:!!(own||(k==='gemini'&&sk&&via==='server')),keyTail:own?String(x.key).slice(-4):''};});return {def:c.def==='daisei'?'daisei':'gemini',p,ready:{gemini:!!(p.gemini.via==='browser'?p.gemini.hasOwnKey:p.gemini.hasKey),daisei:!!(p.daisei.url&&(p.daisei.via==='browser'?p.daisei.hasOwnKey:p.daisei.hasKey))}};}
  function aiSaveConfig(cfgJson){const n=typeof cfgJson==='string'?JSON.parse(cfgJson):cfgJson,c=aiCfg_();c.def=n.def==='daisei'?'daisei':'gemini';['gemini','daisei'].forEach(k=>{const x=n.p&&n.p[k]||{},old=c.p[k]||{},y=Object.assign({},old,x);if(x.key==='-')delete y.key;else if(!x.key)y.key=old.key||'';y.auth=['bearer','api-key','x-api-key'].includes(y.auth)?y.auth:'bearer';y.via=y.via==='browser'?'browser':'server';if(k==='daisei'&&y.url&&!/^https:\/\//i.test(y.url))throw new Error('La URL de Daisei debe empezar por https://');c.p[k]=y;});PropertiesService.getUserProperties().setProperty('ai_cfg',JSON.stringify(c));return aiConfig();}
  function aiBrowserKey(provider){const c=aiCfg_(),x=c.p[provider]||{};if(x.via!=='browser')throw new Error('Este proveedor está configurado para llamarse desde el servidor');if(!x.key)throw new Error('No hay clave propia configurada para este proveedor');return x.key;}
  function aiChat(provider,system,user,opts){opts=opts||{};const c=aiCfg_(),name=provider||c.def,x=c.p[name]||{},sp=PropertiesService.getScriptProperties(),key=x.key||(name==='gemini'?sp.getProperty('GEMINI_API_KEY'):'');if(!key)throw new Error('Falta la clave de '+(x.name||name)+'. Configúrala en ⋯ › Configurar IA… (o en la Suite: menú › Inteligencia artificial…).');if(x.via==='browser')throw new Error('Este proveedor está configurado para llamarse desde el navegador');let r,code,body,o={};if(name==='daisei'){const h={};h[x.auth==='api-key'?'api-key':x.auth==='x-api-key'?'x-api-key':'Authorization']=x.auth==='api-key'||x.auth==='x-api-key'?key:'Bearer '+key;try{r=UrlFetchApp.fetch(x.url,{method:'post',contentType:'application/json',headers:h,payload:JSON.stringify({model:x.model||undefined,messages:[{role:'system',content:system},{role:'user',content:user}],temperature:.3,max_tokens:4000}),muteHttpExceptions:true});}catch(e){throw new Error(String(e.message||e).replaceAll(key,'[oculta]'));}code=r.getResponseCode();body=r.getContentText()||'';try{o=JSON.parse(body);}catch(e){}if(code>=300)throw new Error('Daisei devolvió '+code+': '+String(o.error&&o.error.message||body.slice(0,300)).replaceAll(key,'[oculta]'));const z=o.choices&&o.choices[0]||{},text=z.message&&z.message.content||z.text||o.output_text||o.text||o.response||o.content||'';if(!text)throw new Error('Daisei devolvió una respuesta vacía');return {text:String(text).trim(),provider:name,model:x.model||''};}
  const model=String(x.model||sp.getProperty('GEMINI_MODEL')||'gemini-2.5-flash').replace(/^models\//,''),api='https://generativelanguage.googleapis.com/v1beta/models/',cache=CacheService.getScriptCache(),cands=[x.model||sp.getProperty('GEMINI_MODEL'),cache.get('gemini_ok_model'),'gemini-2.5-flash','gemini-flash-latest','gemini-2.5-flash-lite','gemini-flash-lite-latest','gemini-2.0-flash','gemini-2.0-flash-lite'].filter(Boolean).map(m=>String(m).replace(/^models\//,''));let used='',res=null,noQuota=[];for(let i=0,calls=0;calls<10&&i<cands.length;i++){const m=cands[i];if(cands.indexOf(m)!==i)continue;calls++;r=UrlFetchApp.fetch(api+encodeURIComponent(m)+':generateContent',{method:'post',contentType:'application/json',headers:{'x-goog-api-key':key},payload:JSON.stringify({systemInstruction:{parts:[{text:system}]},contents:[{role:'user',parts:[...(opts.files||[]).map(f=>({inlineData:{mimeType:f.mime,data:f.b64}})),{text:user}]}],generationConfig:{temperature:.3,...(opts.think&&/^gemini-(2\.5|[3-9])/.test(m)?{maxOutputTokens:32768,thinkingConfig:/^gemini-2\.5/.test(m)?{thinkingBudget:Math.min(24576,Math.max(1024,+opts.budget||8192))}:{thinkingLevel:(+opts.budget||8192)>=8192?'high':'low'}}:{maxOutputTokens:8192,...(/^gemini-2\.5/.test(m)?{thinkingConfig:{thinkingBudget:0}}:/^gemini-[3-9]/.test(m)?{thinkingConfig:{thinkingLevel:'low'}}:{})})}}),muteHttpExceptions:true});code=r.getResponseCode();body=r.getContentText()||'';used=m;res=r;if(!(code===404||(code===429&&/limit:\s*0\b/.test(body))||(code===400&&/not (found|supported)/i.test(body))||(code===400&&opts.think&&/think|token/i.test(body))))break;if(code===429)noQuota.push(m);}if(res&&res.getResponseCode()<300)cache.put('gemini_ok_model',used,21600);if(res&&noQuota.length&&res.getResponseCode()===429&&/limit:\s*0\b/.test(res.getContentText()||''))throw new Error('Tu clave de Gemini no tiene cuota gratuita para los modelos disponibles.');code=res.getResponseCode();body=res.getContentText()||'';try{o=JSON.parse(body);}catch(e){}if(code>=300)throw new Error('Gemini no pudo generar la respuesta ('+code+'): '+(code===400&&opts.think&&/think|token/i.test(body)?'el modelo no admite «Pensar más» con estos límites; desmárcalo y vuelve a pedirlo. ':'')+String(o.error&&o.error.message||'error del servicio').replaceAll(key,'[oculta]'));const cand=o.candidates&&o.candidates[0],text=cand&&cand.content&&cand.content.parts&&cand.content.parts.map(p=>p.text||'').join('').trim();if(!text)throw new Error('Gemini devolvió una respuesta vacía');return {text,provider:name,model:used||model};}
  function aiTest(provider){const p=aiConfig().p[provider];if(p.via==='browser')return true;return aiChat(provider,'Responde solo: OK','Prueba de conexión',{test:true});}
  /* @@ai-end */

  return {listModels: listModels, browse: browse, loadModel: loadModel, saveModel: saveModel, saveFile: saveFile, createDraft: createDraft, saveAttachment: saveAttachment, listReadings: listReadings, getReadings: getReadings, listVersions: listVersions, loadVersion: loadVersion, saveConverted: saveConverted, translateTexts: translateTexts, storeUrl: storeUrl, shareMail: shareMail, aiConfig: aiConfig, aiSaveConfig: aiSaveConfig, aiBrowserKey: aiBrowserKey, aiChat: aiChat, aiTest: aiTest};
})();


/* ======================================================================================================
 * Modelo de caja · servidor (de modelocaja/apps-script/Code.gs)
 * ====================================================================================================== */
const APP_modelocaja = (function () {
  /**
   * Modelo de caja · aplicación web de Google Apps Script.
   * Sirve la app (Index.html) y le da acceso a Google Drive (modelos .json, exportaciones Excel y lecturas de Eurostat).
   */
  const FOLDER_NAME = 'Modelo de caja';
  // Para que todo el equipo trabaje en la misma carpeta (por ejemplo, en una Unidad compartida), pega aquí su ID:
  // es la parte final de la dirección de la carpeta en Drive (…/folders/<ID>). Vacío = carpeta «Modelo de caja» en el Drive de cada usuario.
  const FOLDER_ID = '';

  function doGet() {
    return HtmlService.createHtmlOutputFromFile('Index')
      .setTitle('Modelo de caja')
      .addMetaTag('viewport', 'width=device-width, initial-scale=1');
  }

  // carpeta de la app (la indicada en FOLDER_ID o, si no, una con su nombre que se crea la primera vez)
  function folder_() {
    if (FOLDER_ID) return DriveApp.getFolderById(FOLDER_ID);
    const it = DriveApp.getFoldersByName(FOLDER_NAME);
    return it.hasNext() ? it.next() : DriveApp.createFolder(FOLDER_NAME);
  }
  const stamp_ = f => f.getLastUpdated().toISOString();

  // modelos guardados (.json), los más recientes primero
  function listModels() {
    const out = [], it = folder_().getFiles();
    while (it.hasNext()) {
      const f = it.next();
      if (/\.json$/i.test(f.getName())) out.push({id: f.getId(), name: f.getName(), updated: stamp_(f)});
    }
    return out.sort((a, b) => b.updated.localeCompare(a.updated));
  }

  // navegador de carpetas para «Guardar como…» y «Abrir»: id '' = carpeta de la aplicación, 'root' = Mi unidad,
  // 'shared' = Compartido conmigo, o el id de una carpeta. Devuelve la ruta, las subcarpetas y los modelos (.json)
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

  // guarda el modelo. Si ya tiene archivo lo sobrescribe, salvo que otra persona lo haya guardado después de que
  // este usuario lo abriera (expected = fecha de modificación que conocía): entonces avisa sin guardar.
  // Los archivos nuevos se crean en folderId («Guardar como…») o, si no se indica, en la carpeta de la aplicación.
  // keepVer: además se guarda una copia en la carpeta «Versiones» (se conservan las 10 últimas de cada modelo).
  function saveModel(name, content, id, expected, folderId, keepVer) {
    name = /\.json$/i.test(name) ? name : name + '.json';
    const lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      if (id) {
        let f = null;
        try { f = DriveApp.getFileById(id); } catch (e) { f = null; }   // el archivo ya no existe: se crea otro
        if (f && !f.isTrashed()) {
          if (expected && stamp_(f) !== expected) return {conflict: true, id: id, name: f.getName(), updated: stamp_(f)};
          if (!canEdit_(id)) return {readonly: true, id: id, name: f.getName()};   // compartido solo para ver: no se toca
          f.setContent(content);
          if (f.getName() !== name) f.setName(name);
          f = DriveApp.getFileById(id);
          if (keepVer) keepVersion_(id, name, content);
          return {id: id, name: f.getName(), updated: stamp_(f)};
        }
      }
      const dest = folderById_(folderId);
      const f = dest.createFile(name, content, 'application/json');
      if (keepVer) keepVersion_(f.getId(), name, content);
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

  // cuenta de quien usa la app (aparece en los EAC que fija o aprueba)
  function whoAmI() { try { return Session.getActiveUser().getEmail() || ''; } catch (e) { return ''; } }

  // ---------- correo de la pestaña Facturación ----------
  // borrador en el Gmail de quien usa la app (no se envía)
  function createDraft(to, cc, subject, body) {
    const opt = {};
    if (cc) opt.cc = cc;
    GmailApp.createDraft(to || '', subject || '', body || '', opt);
    return 'https://mail.google.com/mail/u/0/#drafts';
  }
  // envío directo desde el Gmail de quien usa la app
  function sendMail(to, cc, subject, body) {
    if (!to) throw new Error('Falta el destinatario');
    const opt = {};
    if (cc) opt.cc = cc;
    GmailApp.sendEmail(to, subject || '', body || '', opt);
    return true;
  }

  // ---------- carpeta de lecturas de Eurostat de cada escalación ----------
  const READING_RE_ = /\.(xlsx|xls|csv|tsv|txt)$/i;
  // archivos de lecturas de una carpeta y de todas sus subcarpetas (Excel, CSV u hojas de cálculo de Google),
  // los más antiguos primero; el nombre lleva la ruta dentro de la carpeta (p. ej. «2024/feb.xlsx»)
  function listReadings(folderId) {
    const root = DriveApp.getFolderById(folderId), out = [], seen = {};
    const walk = (f, path, depth) => {
      if (depth > 10 || seen[f.getId()]) return;   // límite de profundidad y protección ante carpetas repetidas
      seen[f.getId()] = true;
      const it = f.getFiles();
      while (it.hasNext() && out.length < 1000) {
        const x = it.next();
        if (x.isTrashed()) continue;
        if (READING_RE_.test(x.getName()) || x.getMimeType() === MimeType.GOOGLE_SHEETS)
          out.push({id: x.getId(), name: path + x.getName(), mime: x.getMimeType(), updated: stamp_(x)});
      }
      const sub = f.getFolders();
      while (sub.hasNext() && out.length < 1000) { const d = sub.next(); if (!d.isTrashed()) walk(d, path + d.getName() + '/', depth + 1); }
    };
    walk(root, '', 0);
    return {name: root.getName(), files: out.sort((a, b) => a.updated.localeCompare(b.updated))};
  }
  // contenido de varios archivos en base64 (las hojas de Google se exportan a .xlsx)
  function getReadings(ids) {
    return ids.map(id => {
      try {
        const f = DriveApp.getFileById(id);
        let blob;
        if (f.getMimeType() === MimeType.GOOGLE_SHEETS) {
          blob = UrlFetchApp.fetch('https://docs.google.com/spreadsheets/d/' + id + '/export?format=xlsx',
            {headers: {Authorization: 'Bearer ' + ScriptApp.getOAuthToken()}}).getBlob();
        } else blob = f.getBlob();
        return {id: id, name: f.getName(), updated: stamp_(f), b64: Utilities.base64Encode(blob.getBytes())};
      } catch (e) { return {id: id, error: e.message}; }
    });
  }

  // ---------- versiones de los modelos ----------
  // carpeta «Versiones» de la aplicación con una subcarpeta por modelo (con el id de su archivo como nombre y su nombre en la descripción)
  const VERSIONS_ = 10;
  function verFolder_(id, create) {
    const root = folder_(), it = root.getFoldersByName('Versiones');
    const vf = it.hasNext() ? it.next() : create ? root.createFolder('Versiones') : null;
    if (!vf) return null;
    const sub = vf.getFoldersByName(id);
    return sub.hasNext() ? sub.next() : create ? vf.createFolder(id) : null;
  }
  function versionFiles_(d) {
    const out = [], it = d.getFiles();
    while (it.hasNext()) { const f = it.next(); if (!f.isTrashed()) out.push(f); }
    return out.sort((a, b) => b.getDateCreated() - a.getDateCreated());
  }
  // copia del contenido recién guardado; las más antiguas que las 10 últimas van a la papelera
  function keepVersion_(id, name, content) {
    const d = verFolder_(id, true), ts = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH.mm.ss');
    d.setDescription(name);
    d.createFile(name.replace(/\.json$/i, '') + ' · ' + ts + '.json', content, 'application/json');
    versionFiles_(d).slice(VERSIONS_).forEach(f => f.setTrashed(true));
  }
  // versiones guardadas de un modelo, la más reciente primero (at = fecha de guardado; name = nombre del modelo dentro del archivo)
  function listVersions(id) {
    const d = verFolder_(id, false);
    if (!d) return [];
    return versionFiles_(d).slice(0, VERSIONS_).map(f => {
      let name = '';
      try { name = JSON.parse(f.getBlob().getDataAsString('UTF-8')).name || ''; } catch (e) {}
      return {id: f.getId(), at: f.getDateCreated().toISOString(), size: f.getSize(), name: name};
    });
  }
  function loadVersion(vid) {
    const f = DriveApp.getFileById(vid);
    return {content: f.getBlob().getDataAsString('UTF-8'), at: f.getDateCreated().toISOString()};
  }

  // exporta a Hojas de cálculo (target 'sheets', a partir de un .xlsx) o a Presentaciones (target 'slides', a partir de un .pptx):
  // sube el archivo a la carpeta pidiendo a Drive que lo convierta al formato de Google, y devuelve su dirección
  function saveConverted(name, base64, mime, target) {
    const gm = target === 'slides' ? 'application/vnd.google-apps.presentation' : 'application/vnd.google-apps.spreadsheet';
    const meta = {name: name, mimeType: gm, parents: [folder_().getId()]};
    const b = 'suite-panel-' + Utilities.getUuid();
    const pre = '--' + b + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + JSON.stringify(meta) + '\r\n--' + b + '\r\nContent-Type: ' + mime + '\r\n\r\n';
    const payload = Utilities.newBlob(pre).getBytes().concat(Utilities.base64Decode(base64)).concat(Utilities.newBlob('\r\n--' + b + '--').getBytes());
    const res = UrlFetchApp.fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id,webViewLink', {
      method: 'post', contentType: 'multipart/related; boundary=' + b, payload: payload,
      headers: {Authorization: 'Bearer ' + ScriptApp.getOAuthToken()}, muteHttpExceptions: true});
    const out = JSON.parse(res.getContentText() || '{}');
    if (res.getResponseCode() >= 300 || !out.id) throw new Error((out.error && out.error.message) || 'Drive no ha podido convertir el archivo (' + res.getResponseCode() + ')');
    return out.webViewLink || 'https://drive.google.com/open?id=' + out.id;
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
  // dirección para abrir un archivo de la nube: la de la suite (?app=modelocaja&doc=…) o la de esta app (?doc=…)
  function docLink_(id) {
    const base = typeof hubUrl_ === 'function' ? hubUrl_() + '?app=modelocaja&' : ScriptApp.getService().getUrl() + '?';
    return base + 'doc=' + encodeURIComponent(id);
  }
  // aviso por correo al compartir: lo envía la cuenta de quien comparte, con el enlace al archivo
  function shareMail(to, name, id, role, message, lang) {
    to = (Array.isArray(to) ? to : String(to || '').split(/[,;\s]+/)).map(x => String(x).trim()).filter(x => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x));
    if (!to.length) return 0;
    const en = lang && lang !== 'es', me = Session.getActiveUser().getEmail(), link = docLink_(id), app = en ? 'Cash model' : 'Modelo de caja';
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

  /* @@ai-start */
  /* Configuración y llamadas comunes de IA. */
  function aiCfg_(){const up=PropertiesService.getUserProperties();let c={};try{c=JSON.parse(up.getProperty('ai_cfg')||'{}')||{};}catch(e){}c.p=c.p||{};return c;}
  function aiConfig(){const c=aiCfg_(),sp=PropertiesService.getScriptProperties(),sk=sp.getProperty('GEMINI_API_KEY')||'',p={};['gemini','daisei'].forEach(k=>{const x=c.p[k]||{},own=!!x.key,via=x.via==='browser'?'browser':'server';p[k]={name:x.name||(k==='gemini'?'Gemini':'Daisei'),url:x.url||(k==='gemini'?'https://generativelanguage.googleapis.com':''),model:x.model||'',auth:x.auth||'bearer',via,hasOwnKey:own,hasKey:!!(own||(k==='gemini'&&sk&&via==='server')),keyTail:own?String(x.key).slice(-4):''};});return {def:c.def==='daisei'?'daisei':'gemini',p,ready:{gemini:!!(p.gemini.via==='browser'?p.gemini.hasOwnKey:p.gemini.hasKey),daisei:!!(p.daisei.url&&(p.daisei.via==='browser'?p.daisei.hasOwnKey:p.daisei.hasKey))}};}
  function aiSaveConfig(cfgJson){const n=typeof cfgJson==='string'?JSON.parse(cfgJson):cfgJson,c=aiCfg_();c.def=n.def==='daisei'?'daisei':'gemini';['gemini','daisei'].forEach(k=>{const x=n.p&&n.p[k]||{},old=c.p[k]||{},y=Object.assign({},old,x);if(x.key==='-')delete y.key;else if(!x.key)y.key=old.key||'';y.auth=['bearer','api-key','x-api-key'].includes(y.auth)?y.auth:'bearer';y.via=y.via==='browser'?'browser':'server';if(k==='daisei'&&y.url&&!/^https:\/\//i.test(y.url))throw new Error('La URL de Daisei debe empezar por https://');c.p[k]=y;});PropertiesService.getUserProperties().setProperty('ai_cfg',JSON.stringify(c));return aiConfig();}
  function aiBrowserKey(provider){const c=aiCfg_(),x=c.p[provider]||{};if(x.via!=='browser')throw new Error('Este proveedor está configurado para llamarse desde el servidor');if(!x.key)throw new Error('No hay clave propia configurada para este proveedor');return x.key;}
  function aiChat(provider,system,user,opts){opts=opts||{};const c=aiCfg_(),name=provider||c.def,x=c.p[name]||{},sp=PropertiesService.getScriptProperties(),key=x.key||(name==='gemini'?sp.getProperty('GEMINI_API_KEY'):'');if(!key)throw new Error('Falta la clave de '+(x.name||name)+'. Configúrala en ⋯ › Configurar IA… (o en la Suite: menú › Inteligencia artificial…).');if(x.via==='browser')throw new Error('Este proveedor está configurado para llamarse desde el navegador');let r,code,body,o={};if(name==='daisei'){const h={};h[x.auth==='api-key'?'api-key':x.auth==='x-api-key'?'x-api-key':'Authorization']=x.auth==='api-key'||x.auth==='x-api-key'?key:'Bearer '+key;try{r=UrlFetchApp.fetch(x.url,{method:'post',contentType:'application/json',headers:h,payload:JSON.stringify({model:x.model||undefined,messages:[{role:'system',content:system},{role:'user',content:user}],temperature:.3,max_tokens:4000}),muteHttpExceptions:true});}catch(e){throw new Error(String(e.message||e).replaceAll(key,'[oculta]'));}code=r.getResponseCode();body=r.getContentText()||'';try{o=JSON.parse(body);}catch(e){}if(code>=300)throw new Error('Daisei devolvió '+code+': '+String(o.error&&o.error.message||body.slice(0,300)).replaceAll(key,'[oculta]'));const z=o.choices&&o.choices[0]||{},text=z.message&&z.message.content||z.text||o.output_text||o.text||o.response||o.content||'';if(!text)throw new Error('Daisei devolvió una respuesta vacía');return {text:String(text).trim(),provider:name,model:x.model||''};}
  const model=String(x.model||sp.getProperty('GEMINI_MODEL')||'gemini-2.5-flash').replace(/^models\//,''),api='https://generativelanguage.googleapis.com/v1beta/models/',cache=CacheService.getScriptCache(),cands=[x.model||sp.getProperty('GEMINI_MODEL'),cache.get('gemini_ok_model'),'gemini-2.5-flash','gemini-flash-latest','gemini-2.5-flash-lite','gemini-flash-lite-latest','gemini-2.0-flash','gemini-2.0-flash-lite'].filter(Boolean).map(m=>String(m).replace(/^models\//,''));let used='',res=null,noQuota=[];for(let i=0,calls=0;calls<10&&i<cands.length;i++){const m=cands[i];if(cands.indexOf(m)!==i)continue;calls++;r=UrlFetchApp.fetch(api+encodeURIComponent(m)+':generateContent',{method:'post',contentType:'application/json',headers:{'x-goog-api-key':key},payload:JSON.stringify({systemInstruction:{parts:[{text:system}]},contents:[{role:'user',parts:[...(opts.files||[]).map(f=>({inlineData:{mimeType:f.mime,data:f.b64}})),{text:user}]}],generationConfig:{temperature:.3,...(opts.think&&/^gemini-(2\.5|[3-9])/.test(m)?{maxOutputTokens:32768,thinkingConfig:/^gemini-2\.5/.test(m)?{thinkingBudget:Math.min(24576,Math.max(1024,+opts.budget||8192))}:{thinkingLevel:(+opts.budget||8192)>=8192?'high':'low'}}:{maxOutputTokens:8192,...(/^gemini-2\.5/.test(m)?{thinkingConfig:{thinkingBudget:0}}:/^gemini-[3-9]/.test(m)?{thinkingConfig:{thinkingLevel:'low'}}:{})})}}),muteHttpExceptions:true});code=r.getResponseCode();body=r.getContentText()||'';used=m;res=r;if(!(code===404||(code===429&&/limit:\s*0\b/.test(body))||(code===400&&/not (found|supported)/i.test(body))||(code===400&&opts.think&&/think|token/i.test(body))))break;if(code===429)noQuota.push(m);}if(res&&res.getResponseCode()<300)cache.put('gemini_ok_model',used,21600);if(res&&noQuota.length&&res.getResponseCode()===429&&/limit:\s*0\b/.test(res.getContentText()||''))throw new Error('Tu clave de Gemini no tiene cuota gratuita para los modelos disponibles.');code=res.getResponseCode();body=res.getContentText()||'';try{o=JSON.parse(body);}catch(e){}if(code>=300)throw new Error('Gemini no pudo generar la respuesta ('+code+'): '+(code===400&&opts.think&&/think|token/i.test(body)?'el modelo no admite «Pensar más» con estos límites; desmárcalo y vuelve a pedirlo. ':'')+String(o.error&&o.error.message||'error del servicio').replaceAll(key,'[oculta]'));const cand=o.candidates&&o.candidates[0],text=cand&&cand.content&&cand.content.parts&&cand.content.parts.map(p=>p.text||'').join('').trim();if(!text)throw new Error('Gemini devolvió una respuesta vacía');return {text,provider:name,model:used||model};}
  function aiTest(provider){const p=aiConfig().p[provider];if(p.via==='browser')return true;return aiChat(provider,'Responde solo: OK','Prueba de conexión',{test:true});}
  /* @@ai-end */

  return {listModels: listModels, browse: browse, loadModel: loadModel, saveModel: saveModel, saveFile: saveFile, whoAmI: whoAmI, createDraft: createDraft, sendMail: sendMail, listReadings: listReadings, getReadings: getReadings, listVersions: listVersions, loadVersion: loadVersion, saveConverted: saveConverted, translateTexts: translateTexts, storeUrl: storeUrl, shareMail: shareMail, aiConfig: aiConfig, aiSaveConfig: aiSaveConfig, aiBrowserKey: aiBrowserKey, aiChat: aiChat, aiTest: aiTest};
})();


/* ======================================================================================================
 * Intereses de Demora · servidor (de intereses/apps-script/Code.gs)
 * ====================================================================================================== */
const APP_intereses = (function () {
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

  return {browse: browse, loadModel: loadModel, saveModel: saveModel, saveFile: saveFile, saveAttachment: saveAttachment, saveConverted: saveConverted, ecbCsv: ecbCsv, translateTexts: translateTexts, storeTicket: storeTicket, storeUrl: storeUrl, shareMail: shareMail};
})();


/* ======================================================================================================
 * Calendario de Auditoría · servidor (de calendario/apps-script/Code.gs)
 * ====================================================================================================== */
const APP_calendario = (function () {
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

  return {browse: browse, loadModel: loadModel, saveModel: saveModel, saveFile: saveFile, createDraft: createDraft, syncEvent: syncEvent, translateTexts: translateTexts, storeUrl: storeUrl, shareMail: shareMail};
})();


/* ======================================================================================================
 * Gestión de Auditoría · servidor (de auditoria/apps-script/Code.gs)
 * ====================================================================================================== */
const APP_auditoria = (function () {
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
    const u = hubUrl_() + '?app=auditoria&k=' + adminKey_();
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
    return {email: email, url: auditUrl_(), key: adminKey_()};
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
    const audit = [s.audit.entity, s.audit.year].filter(String).join(' '), app = hubUrl_() + '?app=auditoria&k=' + adminKey_();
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

  return {whoAmI: whoAmI, browse: browse, loadModel: loadModel, stamp: stamp, saveModel: saveModel, uploadAttachment: uploadAttachment, zipFiles: zipFiles, saveFile: saveFile, sendMail: sendMail, createDraft: createDraft, formData: formData, formUpload: formUpload, formSubmit: formSubmit, translateTexts: translateTexts};
})();


/* ======================================================================================================
 * Cuadros y Gráficos · servidor (de graficos/apps-script/Code.gs)
 * ====================================================================================================== */
const APP_graficos = (function () {
  /**
   * Cuadros y Gráficos · aplicación web de Google Apps Script.
   * Sirve la app (Index.html) y le da acceso a Google Drive: informes .json, exportaciones (Excel, PowerPoint, PNG)
   * y conversión directa a Hojas de cálculo (Sheets) y Presentaciones (Slides) de Google.
   */
  const FOLDER_NAME = 'Cuadros y Gráficos';
  // Para que todo el equipo trabaje en la misma carpeta (por ejemplo, en una Unidad compartida), pega aquí su ID:
  // es la parte final de la dirección de la carpeta en Drive (…/folders/<ID>). Vacío = carpeta «Cuadros y Gráficos» en el Drive de cada usuario.
  const FOLDER_ID = '';

  function doGet() {
    return HtmlService.createHtmlOutputFromFile('Index')
      .setTitle('Cuadros y Gráficos')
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
  // 'shared' = Compartido conmigo, o el id de una carpeta. Devuelve la ruta, las subcarpetas y los informes (.json)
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

  // guarda el informe. Si ya tiene archivo lo sobrescribe, salvo que otra persona lo haya guardado después de que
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

  // exportaciones (Excel, PowerPoint, PNG…): llegan en base64 y se guardan en la carpeta
  function saveFile(name, base64, mime) {
    const blob = Utilities.newBlob(Utilities.base64Decode(base64), mime, name);
    return folder_().createFile(blob).getUrl();
  }

  // exporta a Hojas de cálculo (target 'sheets', a partir de un .xlsx) o a Presentaciones (target 'slides', a partir de un .pptx):
  // sube el archivo a la carpeta pidiendo a Drive que lo convierta al formato de Google, y devuelve su dirección
  function saveConverted(name, base64, mime, target) {
    const gm = target === 'slides' ? 'application/vnd.google-apps.presentation' : 'application/vnd.google-apps.spreadsheet';
    const meta = {name: name, mimeType: gm, parents: [folder_().getId()]};
    const b = 'cuadros-graficos-' + Utilities.getUuid();
    const pre = '--' + b + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + JSON.stringify(meta) + '\r\n--' + b + '\r\nContent-Type: ' + mime + '\r\n\r\n';
    const payload = Utilities.newBlob(pre).getBytes().concat(Utilities.base64Decode(base64)).concat(Utilities.newBlob('\r\n--' + b + '--').getBytes());
    const res = UrlFetchApp.fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id,webViewLink', {
      method: 'post', contentType: 'multipart/related; boundary=' + b, payload: payload,
      headers: {Authorization: 'Bearer ' + ScriptApp.getOAuthToken()}, muteHttpExceptions: true});
    const out = JSON.parse(res.getContentText() || '{}');
    if (res.getResponseCode() >= 300 || !out.id) throw new Error((out.error && out.error.message) || 'Drive no ha podido convertir el archivo (' + res.getResponseCode() + ')');
    return out.webViewLink || 'https://drive.google.com/open?id=' + out.id;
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
  // dirección para abrir un archivo de la nube: la de la suite (?app=graficos&doc=…) o la de esta app (?doc=…)
  function docLink_(id) {
    const base = typeof hubUrl_ === 'function' ? hubUrl_() + '?app=graficos&' : ScriptApp.getService().getUrl() + '?';
    return base + 'doc=' + encodeURIComponent(id);
  }
  // aviso por correo al compartir: lo envía la cuenta de quien comparte, con el enlace al archivo
  function shareMail(to, name, id, role, message, lang) {
    to = (Array.isArray(to) ? to : String(to || '').split(/[,;\s]+/)).map(x => String(x).trim()).filter(x => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x));
    if (!to.length) return 0;
    const en = lang && lang !== 'es', me = Session.getActiveUser().getEmail(), link = docLink_(id), app = en ? 'Tables & Charts' : 'Cuadros y Gráficos';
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

  /* @@ai-start */
  /* Configuración y llamadas comunes de IA. */
  function aiCfg_(){const up=PropertiesService.getUserProperties();let c={};try{c=JSON.parse(up.getProperty('ai_cfg')||'{}')||{};}catch(e){}c.p=c.p||{};return c;}
  function aiConfig(){const c=aiCfg_(),sp=PropertiesService.getScriptProperties(),sk=sp.getProperty('GEMINI_API_KEY')||'',p={};['gemini','daisei'].forEach(k=>{const x=c.p[k]||{},own=!!x.key,via=x.via==='browser'?'browser':'server';p[k]={name:x.name||(k==='gemini'?'Gemini':'Daisei'),url:x.url||(k==='gemini'?'https://generativelanguage.googleapis.com':''),model:x.model||'',auth:x.auth||'bearer',via,hasOwnKey:own,hasKey:!!(own||(k==='gemini'&&sk&&via==='server')),keyTail:own?String(x.key).slice(-4):''};});return {def:c.def==='daisei'?'daisei':'gemini',p,ready:{gemini:!!(p.gemini.via==='browser'?p.gemini.hasOwnKey:p.gemini.hasKey),daisei:!!(p.daisei.url&&(p.daisei.via==='browser'?p.daisei.hasOwnKey:p.daisei.hasKey))}};}
  function aiSaveConfig(cfgJson){const n=typeof cfgJson==='string'?JSON.parse(cfgJson):cfgJson,c=aiCfg_();c.def=n.def==='daisei'?'daisei':'gemini';['gemini','daisei'].forEach(k=>{const x=n.p&&n.p[k]||{},old=c.p[k]||{},y=Object.assign({},old,x);if(x.key==='-')delete y.key;else if(!x.key)y.key=old.key||'';y.auth=['bearer','api-key','x-api-key'].includes(y.auth)?y.auth:'bearer';y.via=y.via==='browser'?'browser':'server';if(k==='daisei'&&y.url&&!/^https:\/\//i.test(y.url))throw new Error('La URL de Daisei debe empezar por https://');c.p[k]=y;});PropertiesService.getUserProperties().setProperty('ai_cfg',JSON.stringify(c));return aiConfig();}
  function aiBrowserKey(provider){const c=aiCfg_(),x=c.p[provider]||{};if(x.via!=='browser')throw new Error('Este proveedor está configurado para llamarse desde el servidor');if(!x.key)throw new Error('No hay clave propia configurada para este proveedor');return x.key;}
  function aiChat(provider,system,user,opts){opts=opts||{};const c=aiCfg_(),name=provider||c.def,x=c.p[name]||{},sp=PropertiesService.getScriptProperties(),key=x.key||(name==='gemini'?sp.getProperty('GEMINI_API_KEY'):'');if(!key)throw new Error('Falta la clave de '+(x.name||name)+'. Configúrala en ⋯ › Configurar IA… (o en la Suite: menú › Inteligencia artificial…).');if(x.via==='browser')throw new Error('Este proveedor está configurado para llamarse desde el navegador');let r,code,body,o={};if(name==='daisei'){const h={};h[x.auth==='api-key'?'api-key':x.auth==='x-api-key'?'x-api-key':'Authorization']=x.auth==='api-key'||x.auth==='x-api-key'?key:'Bearer '+key;try{r=UrlFetchApp.fetch(x.url,{method:'post',contentType:'application/json',headers:h,payload:JSON.stringify({model:x.model||undefined,messages:[{role:'system',content:system},{role:'user',content:user}],temperature:.3,max_tokens:4000}),muteHttpExceptions:true});}catch(e){throw new Error(String(e.message||e).replaceAll(key,'[oculta]'));}code=r.getResponseCode();body=r.getContentText()||'';try{o=JSON.parse(body);}catch(e){}if(code>=300)throw new Error('Daisei devolvió '+code+': '+String(o.error&&o.error.message||body.slice(0,300)).replaceAll(key,'[oculta]'));const z=o.choices&&o.choices[0]||{},text=z.message&&z.message.content||z.text||o.output_text||o.text||o.response||o.content||'';if(!text)throw new Error('Daisei devolvió una respuesta vacía');return {text:String(text).trim(),provider:name,model:x.model||''};}
  const model=String(x.model||sp.getProperty('GEMINI_MODEL')||'gemini-2.5-flash').replace(/^models\//,''),api='https://generativelanguage.googleapis.com/v1beta/models/',cache=CacheService.getScriptCache(),cands=[x.model||sp.getProperty('GEMINI_MODEL'),cache.get('gemini_ok_model'),'gemini-2.5-flash','gemini-flash-latest','gemini-2.5-flash-lite','gemini-flash-lite-latest','gemini-2.0-flash','gemini-2.0-flash-lite'].filter(Boolean).map(m=>String(m).replace(/^models\//,''));let used='',res=null,noQuota=[];for(let i=0,calls=0;calls<10&&i<cands.length;i++){const m=cands[i];if(cands.indexOf(m)!==i)continue;calls++;r=UrlFetchApp.fetch(api+encodeURIComponent(m)+':generateContent',{method:'post',contentType:'application/json',headers:{'x-goog-api-key':key},payload:JSON.stringify({systemInstruction:{parts:[{text:system}]},contents:[{role:'user',parts:[...(opts.files||[]).map(f=>({inlineData:{mimeType:f.mime,data:f.b64}})),{text:user}]}],generationConfig:{temperature:.3,...(opts.think&&/^gemini-(2\.5|[3-9])/.test(m)?{maxOutputTokens:32768,thinkingConfig:/^gemini-2\.5/.test(m)?{thinkingBudget:Math.min(24576,Math.max(1024,+opts.budget||8192))}:{thinkingLevel:(+opts.budget||8192)>=8192?'high':'low'}}:{maxOutputTokens:8192,...(/^gemini-2\.5/.test(m)?{thinkingConfig:{thinkingBudget:0}}:/^gemini-[3-9]/.test(m)?{thinkingConfig:{thinkingLevel:'low'}}:{})})}}),muteHttpExceptions:true});code=r.getResponseCode();body=r.getContentText()||'';used=m;res=r;if(!(code===404||(code===429&&/limit:\s*0\b/.test(body))||(code===400&&/not (found|supported)/i.test(body))||(code===400&&opts.think&&/think|token/i.test(body))))break;if(code===429)noQuota.push(m);}if(res&&res.getResponseCode()<300)cache.put('gemini_ok_model',used,21600);if(res&&noQuota.length&&res.getResponseCode()===429&&/limit:\s*0\b/.test(res.getContentText()||''))throw new Error('Tu clave de Gemini no tiene cuota gratuita para los modelos disponibles.');code=res.getResponseCode();body=res.getContentText()||'';try{o=JSON.parse(body);}catch(e){}if(code>=300)throw new Error('Gemini no pudo generar la respuesta ('+code+'): '+(code===400&&opts.think&&/think|token/i.test(body)?'el modelo no admite «Pensar más» con estos límites; desmárcalo y vuelve a pedirlo. ':'')+String(o.error&&o.error.message||'error del servicio').replaceAll(key,'[oculta]'));const cand=o.candidates&&o.candidates[0],text=cand&&cand.content&&cand.content.parts&&cand.content.parts.map(p=>p.text||'').join('').trim();if(!text)throw new Error('Gemini devolvió una respuesta vacía');return {text,provider:name,model:used||model};}
  function aiTest(provider){const p=aiConfig().p[provider];if(p.via==='browser')return true;return aiChat(provider,'Responde solo: OK','Prueba de conexión',{test:true});}
  /* @@ai-end */

  return {browse: browse, loadModel: loadModel, saveModel: saveModel, saveFile: saveFile, saveConverted: saveConverted, translateTexts: translateTexts, storeUrl: storeUrl, shareMail: shareMail, aiConfig: aiConfig, aiSaveConfig: aiSaveConfig, aiBrowserKey: aiBrowserKey, aiChat: aiChat, aiTest: aiTest};
})();


/* ======================================================================================================
 * Flujos de caja · servidor (de flujoscaja/apps-script/Code.gs)
 * ====================================================================================================== */
const APP_flujoscaja = (function () {
  /**
   * Flujos de caja · aplicación web de Google Apps Script.
   * Sirve la app (Index.html) y le da acceso a Google Drive (modelos .json y exportaciones Excel)
   * y a Gmail (borradores de solicitud de facturación).
   */
  const FOLDER_NAME = 'Flujos de caja';
  // Para que todo el equipo trabaje en la misma carpeta (por ejemplo, en una Unidad compartida), pega aquí su ID:
  // es la parte final de la dirección de la carpeta en Drive (…/folders/<ID>). Vacío = carpeta «Flujos de caja» en el Drive de cada usuario.
  const FOLDER_ID = '';

  function doGet() {
    return HtmlService.createHtmlOutputFromFile('Index')
      .setTitle('Flujos de caja')
      .addMetaTag('viewport', 'width=device-width, initial-scale=1');
  }

  // carpeta de la app (la indicada en FOLDER_ID o, si no, una con su nombre que se crea la primera vez)
  function folder_() {
    if (FOLDER_ID) return DriveApp.getFolderById(FOLDER_ID);
    const it = DriveApp.getFoldersByName(FOLDER_NAME);
    return it.hasNext() ? it.next() : DriveApp.createFolder(FOLDER_NAME);
  }
  const stamp_ = f => f.getLastUpdated().toISOString();

  // modelos guardados (.json), los más recientes primero
  function listModels() {
    const out = [], it = folder_().getFiles();
    while (it.hasNext()) {
      const f = it.next();
      if (/\.json$/i.test(f.getName())) out.push({id: f.getId(), name: f.getName(), updated: stamp_(f)});
    }
    return out.sort((a, b) => b.updated.localeCompare(a.updated));
  }

  // navegador de carpetas para «Guardar como…» y «Abrir»: id '' = carpeta de la aplicación, 'root' = Mi unidad,
  // 'shared' = Compartido conmigo, o el id de una carpeta. Devuelve la ruta, las subcarpetas y los modelos (.json)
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

  // guarda el modelo. Si ya tiene archivo lo sobrescribe, salvo que otra persona lo haya guardado después de que
  // este usuario lo abriera (expected = fecha de modificación que conocía): entonces avisa sin guardar.
  // Los archivos nuevos se crean en folderId («Guardar como…») o, si no se indica, en la carpeta de la aplicación.
  // keepVer: además se guarda una copia en la carpeta «Versiones» (se conservan las 10 últimas de cada modelo).
  function saveModel(name, content, id, expected, folderId, keepVer) {
    name = /\.json$/i.test(name) ? name : name + '.json';
    const lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      if (id) {
        let f = null;
        try { f = DriveApp.getFileById(id); } catch (e) { f = null; }   // el archivo ya no existe: se crea otro
        if (f && !f.isTrashed()) {
          if (expected && stamp_(f) !== expected) return {conflict: true, id: id, name: f.getName(), updated: stamp_(f)};
          if (!canEdit_(id)) return {readonly: true, id: id, name: f.getName()};   // compartido solo para ver: no se toca
          f.setContent(content);
          if (f.getName() !== name) f.setName(name);
          f = DriveApp.getFileById(id);
          if (keepVer) keepVersion_(id, name, content);
          return {id: id, name: f.getName(), updated: stamp_(f)};
        }
      }
      const dest = folderById_(folderId);
      const f = dest.createFile(name, content, 'application/json');
      if (keepVer) keepVersion_(f.getId(), name, content);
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

  // ---------- carpeta de archivos de origen de Flujos de caja ----------
  const READING_RE_ = /\.(xlsx|xlsm|xls|csv|tsv|txt)$/i;
  // archivos de origen de una carpeta y de todas sus subcarpetas (Excel, CSV u hojas de cálculo de Google),
  // los más antiguos primero; el nombre lleva la ruta dentro de la carpeta (p. ej. «2024/feb.xlsx»)
  function listReadings(folderId) {
    const root = DriveApp.getFolderById(folderId), out = [], seen = {};
    const walk = (f, path, depth) => {
      if (depth > 10 || seen[f.getId()]) return;   // límite de profundidad y protección ante carpetas repetidas
      seen[f.getId()] = true;
      const it = f.getFiles();
      while (it.hasNext() && out.length < 1000) {
        const x = it.next();
        if (x.isTrashed()) continue;
        if (READING_RE_.test(x.getName()) || x.getMimeType() === MimeType.GOOGLE_SHEETS)
          out.push({id: x.getId(), name: path + x.getName(), mime: x.getMimeType(), updated: stamp_(x)});
      }
      const sub = f.getFolders();
      while (sub.hasNext() && out.length < 1000) { const d = sub.next(); if (!d.isTrashed()) walk(d, path + d.getName() + '/', depth + 1); }
    };
    walk(root, '', 0);
    return {name: root.getName(), files: out.sort((a, b) => a.updated.localeCompare(b.updated))};
  }
  // contenido de varios archivos en base64 (las hojas de Google se exportan a .xlsx)
  function getReadings(ids) {
    return ids.map(id => {
      try {
        const f = DriveApp.getFileById(id);
        let blob;
        if (f.getMimeType() === MimeType.GOOGLE_SHEETS) {
          blob = UrlFetchApp.fetch('https://docs.google.com/spreadsheets/d/' + id + '/export?format=xlsx',
            {headers: {Authorization: 'Bearer ' + ScriptApp.getOAuthToken()}}).getBlob();
        } else blob = f.getBlob();
        return {id: id, name: f.getName(), updated: stamp_(f), b64: Utilities.base64Encode(blob.getBytes())};
      } catch (e) { return {id: id, error: e.message}; }
    });
  }

  // ---------- versiones de los modelos ----------
  // carpeta «Versiones» de la aplicación con una subcarpeta por modelo (con el id de su archivo como nombre y su nombre en la descripción)
  const VERSIONS_ = 10;
  function verFolder_(id, create) {
    const root = folder_(), it = root.getFoldersByName('Versiones');
    const vf = it.hasNext() ? it.next() : create ? root.createFolder('Versiones') : null;
    if (!vf) return null;
    const sub = vf.getFoldersByName(id);
    return sub.hasNext() ? sub.next() : create ? vf.createFolder(id) : null;
  }
  function versionFiles_(d) {
    const out = [], it = d.getFiles();
    while (it.hasNext()) { const f = it.next(); if (!f.isTrashed()) out.push(f); }
    return out.sort((a, b) => b.getDateCreated() - a.getDateCreated());
  }
  // copia del contenido recién guardado; las más antiguas que las 10 últimas van a la papelera
  function keepVersion_(id, name, content) {
    const d = verFolder_(id, true), ts = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH.mm.ss');
    d.setDescription(name);
    d.createFile(name.replace(/\.json$/i, '') + ' · ' + ts + '.json', content, 'application/json');
    versionFiles_(d).slice(VERSIONS_).forEach(f => f.setTrashed(true));
  }
  // versiones guardadas de un modelo, la más reciente primero (at = fecha de guardado; name = nombre del modelo dentro del archivo)
  function listVersions(id) {
    const d = verFolder_(id, false);
    if (!d) return [];
    return versionFiles_(d).slice(0, VERSIONS_).map(f => {
      let name = '';
      try { name = JSON.parse(f.getBlob().getDataAsString('UTF-8')).name || ''; } catch (e) {}
      return {id: f.getId(), at: f.getDateCreated().toISOString(), size: f.getSize(), name: name};
    });
  }
  function loadVersion(vid) {
    const f = DriveApp.getFileById(vid);
    return {content: f.getBlob().getDataAsString('UTF-8'), at: f.getDateCreated().toISOString()};
  }

  // exporta a Hojas de cálculo (target 'sheets', a partir de un .xlsx) o a Presentaciones (target 'slides', a partir de un .pptx):
  // sube el archivo a la carpeta pidiendo a Drive que lo convierta al formato de Google, y devuelve su dirección
  function saveConverted(name, base64, mime, target) {
    const gm = target === 'slides' ? 'application/vnd.google-apps.presentation' : 'application/vnd.google-apps.spreadsheet';
    const meta = {name: name, mimeType: gm, parents: [folder_().getId()]};
    const b = 'suite-panel-' + Utilities.getUuid();
    const pre = '--' + b + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + JSON.stringify(meta) + '\r\n--' + b + '\r\nContent-Type: ' + mime + '\r\n\r\n';
    const payload = Utilities.newBlob(pre).getBytes().concat(Utilities.base64Decode(base64)).concat(Utilities.newBlob('\r\n--' + b + '--').getBytes());
    const res = UrlFetchApp.fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id,webViewLink', {
      method: 'post', contentType: 'multipart/related; boundary=' + b, payload: payload,
      headers: {Authorization: 'Bearer ' + ScriptApp.getOAuthToken()}, muteHttpExceptions: true});
    const out = JSON.parse(res.getContentText() || '{}');
    if (res.getResponseCode() >= 300 || !out.id) throw new Error((out.error && out.error.message) || 'Drive no ha podido convertir el archivo (' + res.getResponseCode() + ')');
    return out.webViewLink || 'https://drive.google.com/open?id=' + out.id;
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
  // dirección para abrir un archivo de la nube: la de la suite (?app=flujoscaja&doc=…) o la de esta app (?doc=…)
  function docLink_(id) {
    const base = typeof hubUrl_ === 'function' ? hubUrl_() + '?app=flujoscaja&' : ScriptApp.getService().getUrl() + '?';
    return base + 'doc=' + encodeURIComponent(id);
  }
  // aviso por correo al compartir: lo envía la cuenta de quien comparte, con el enlace al archivo
  function shareMail(to, name, id, role, message, lang) {
    to = (Array.isArray(to) ? to : String(to || '').split(/[,;\s]+/)).map(x => String(x).trim()).filter(x => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x));
    if (!to.length) return 0;
    const en = lang && lang !== 'es', me = Session.getActiveUser().getEmail(), link = docLink_(id), app = en ? 'Cash flows' : 'Flujos de caja';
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

  function prompt_(data,lang){ return (lang==='en'?'You are a financial analyst/controller for a consolidated group. Write monthly free cash flow (FCF) comments for management: one summary paragraph followed by 4–8 bullets beginning "- ". Analyse EBITDA, working capital changes, capex, taxes and interest, cash conversion (FCF/EBITDA), the companies contributing or consuming the most cash, variances against the previous month, the same month last year and the average, trends, detected alerts and manual adjustments, and identify risks. Use formatted figures and percentages. Do not invent data. Plain text, no markdown except the bullets. Respond in English.':'Eres analista financiero/controller de un grupo consolidado. Redacta comentarios mensuales sobre el free cash flow (FCF) para la dirección: un párrafo de resumen seguido de 4–8 viñetas que empiecen por «- ». Analiza EBITDA, variación de circulante, capex, impuestos e intereses, la conversión de caja (FCF/EBITDA), las compañías que más aportan o consumen caja, las desviaciones frente al mes anterior, el mismo mes del año anterior y la media, las tendencias, las alertas detectadas y los ajustes manuales, y señala riesgos. Usa cifras formateadas y porcentajes. No inventes datos. Texto plano, sin markdown salvo las viñetas. Responde en español.'); }

  function aiPrompt(payload,lang){const d=typeof payload==='string'?JSON.parse(payload):payload;return {system:prompt_(d,lang==='en'?'en':'es'),user:'Resumen JSON del flujo de caja:\n'+JSON.stringify(d)};}
  /* @@ai-start */
  /* Configuración y llamadas comunes de IA. */
  function aiCfg_(){const up=PropertiesService.getUserProperties();let c={};try{c=JSON.parse(up.getProperty('ai_cfg')||'{}')||{};}catch(e){}c.p=c.p||{};return c;}
  function aiConfig(){const c=aiCfg_(),sp=PropertiesService.getScriptProperties(),sk=sp.getProperty('GEMINI_API_KEY')||'',p={};['gemini','daisei'].forEach(k=>{const x=c.p[k]||{},own=!!x.key,via=x.via==='browser'?'browser':'server';p[k]={name:x.name||(k==='gemini'?'Gemini':'Daisei'),url:x.url||(k==='gemini'?'https://generativelanguage.googleapis.com':''),model:x.model||'',auth:x.auth||'bearer',via,hasOwnKey:own,hasKey:!!(own||(k==='gemini'&&sk&&via==='server')),keyTail:own?String(x.key).slice(-4):''};});return {def:c.def==='daisei'?'daisei':'gemini',p,ready:{gemini:!!(p.gemini.via==='browser'?p.gemini.hasOwnKey:p.gemini.hasKey),daisei:!!(p.daisei.url&&(p.daisei.via==='browser'?p.daisei.hasOwnKey:p.daisei.hasKey))}};}
  function aiSaveConfig(cfgJson){const n=typeof cfgJson==='string'?JSON.parse(cfgJson):cfgJson,c=aiCfg_();c.def=n.def==='daisei'?'daisei':'gemini';['gemini','daisei'].forEach(k=>{const x=n.p&&n.p[k]||{},old=c.p[k]||{},y=Object.assign({},old,x);if(x.key==='-')delete y.key;else if(!x.key)y.key=old.key||'';y.auth=['bearer','api-key','x-api-key'].includes(y.auth)?y.auth:'bearer';y.via=y.via==='browser'?'browser':'server';if(k==='daisei'&&y.url&&!/^https:\/\//i.test(y.url))throw new Error('La URL de Daisei debe empezar por https://');c.p[k]=y;});PropertiesService.getUserProperties().setProperty('ai_cfg',JSON.stringify(c));return aiConfig();}
  function aiBrowserKey(provider){const c=aiCfg_(),x=c.p[provider]||{};if(x.via!=='browser')throw new Error('Este proveedor está configurado para llamarse desde el servidor');if(!x.key)throw new Error('No hay clave propia configurada para este proveedor');return x.key;}
  function aiChat(provider,system,user,opts){opts=opts||{};const c=aiCfg_(),name=provider||c.def,x=c.p[name]||{},sp=PropertiesService.getScriptProperties(),key=x.key||(name==='gemini'?sp.getProperty('GEMINI_API_KEY'):'');if(!key)throw new Error('Falta la clave de '+(x.name||name)+'. Configúrala en ⋯ › Configurar IA… (o en la Suite: menú › Inteligencia artificial…).');if(x.via==='browser')throw new Error('Este proveedor está configurado para llamarse desde el navegador');let r,code,body,o={};if(name==='daisei'){const h={};h[x.auth==='api-key'?'api-key':x.auth==='x-api-key'?'x-api-key':'Authorization']=x.auth==='api-key'||x.auth==='x-api-key'?key:'Bearer '+key;try{r=UrlFetchApp.fetch(x.url,{method:'post',contentType:'application/json',headers:h,payload:JSON.stringify({model:x.model||undefined,messages:[{role:'system',content:system},{role:'user',content:user}],temperature:.3,max_tokens:4000}),muteHttpExceptions:true});}catch(e){throw new Error(String(e.message||e).replaceAll(key,'[oculta]'));}code=r.getResponseCode();body=r.getContentText()||'';try{o=JSON.parse(body);}catch(e){}if(code>=300)throw new Error('Daisei devolvió '+code+': '+String(o.error&&o.error.message||body.slice(0,300)).replaceAll(key,'[oculta]'));const z=o.choices&&o.choices[0]||{},text=z.message&&z.message.content||z.text||o.output_text||o.text||o.response||o.content||'';if(!text)throw new Error('Daisei devolvió una respuesta vacía');return {text:String(text).trim(),provider:name,model:x.model||''};}
  const model=String(x.model||sp.getProperty('GEMINI_MODEL')||'gemini-2.5-flash').replace(/^models\//,''),api='https://generativelanguage.googleapis.com/v1beta/models/',cache=CacheService.getScriptCache(),cands=[x.model||sp.getProperty('GEMINI_MODEL'),cache.get('gemini_ok_model'),'gemini-2.5-flash','gemini-flash-latest','gemini-2.5-flash-lite','gemini-flash-lite-latest','gemini-2.0-flash','gemini-2.0-flash-lite'].filter(Boolean).map(m=>String(m).replace(/^models\//,''));let used='',res=null,noQuota=[];for(let i=0,calls=0;calls<10&&i<cands.length;i++){const m=cands[i];if(cands.indexOf(m)!==i)continue;calls++;r=UrlFetchApp.fetch(api+encodeURIComponent(m)+':generateContent',{method:'post',contentType:'application/json',headers:{'x-goog-api-key':key},payload:JSON.stringify({systemInstruction:{parts:[{text:system}]},contents:[{role:'user',parts:[...(opts.files||[]).map(f=>({inlineData:{mimeType:f.mime,data:f.b64}})),{text:user}]}],generationConfig:{temperature:.3,...(opts.think&&/^gemini-(2\.5|[3-9])/.test(m)?{maxOutputTokens:32768,thinkingConfig:/^gemini-2\.5/.test(m)?{thinkingBudget:Math.min(24576,Math.max(1024,+opts.budget||8192))}:{thinkingLevel:(+opts.budget||8192)>=8192?'high':'low'}}:{maxOutputTokens:8192,...(/^gemini-2\.5/.test(m)?{thinkingConfig:{thinkingBudget:0}}:/^gemini-[3-9]/.test(m)?{thinkingConfig:{thinkingLevel:'low'}}:{})})}}),muteHttpExceptions:true});code=r.getResponseCode();body=r.getContentText()||'';used=m;res=r;if(!(code===404||(code===429&&/limit:\s*0\b/.test(body))||(code===400&&/not (found|supported)/i.test(body))||(code===400&&opts.think&&/think|token/i.test(body))))break;if(code===429)noQuota.push(m);}if(res&&res.getResponseCode()<300)cache.put('gemini_ok_model',used,21600);if(res&&noQuota.length&&res.getResponseCode()===429&&/limit:\s*0\b/.test(res.getContentText()||''))throw new Error('Tu clave de Gemini no tiene cuota gratuita para los modelos disponibles.');code=res.getResponseCode();body=res.getContentText()||'';try{o=JSON.parse(body);}catch(e){}if(code>=300)throw new Error('Gemini no pudo generar la respuesta ('+code+'): '+(code===400&&opts.think&&/think|token/i.test(body)?'el modelo no admite «Pensar más» con estos límites; desmárcalo y vuelve a pedirlo. ':'')+String(o.error&&o.error.message||'error del servicio').replaceAll(key,'[oculta]'));const cand=o.candidates&&o.candidates[0],text=cand&&cand.content&&cand.content.parts&&cand.content.parts.map(p=>p.text||'').join('').trim();if(!text)throw new Error('Gemini devolvió una respuesta vacía');return {text,provider:name,model:used||model};}
  function aiTest(provider){const p=aiConfig().p[provider];if(p.via==='browser')return true;return aiChat(provider,'Responde solo: OK','Prueba de conexión',{test:true});}
  /* @@ai-end */

  return {listModels: listModels, browse: browse, loadModel: loadModel, saveModel: saveModel, saveFile: saveFile, listReadings: listReadings, getReadings: getReadings, listVersions: listVersions, loadVersion: loadVersion, saveConverted: saveConverted, translateTexts: translateTexts, storeUrl: storeUrl, shareMail: shareMail, aiPrompt: aiPrompt, aiConfig: aiConfig, aiSaveConfig: aiSaveConfig, aiBrowserKey: aiBrowserKey, aiChat: aiChat, aiTest: aiTest};
})();


/* ======================================================================================================
 * Reporte cierre · servidor (de reportecierre/apps-script/Code.gs)
 * ====================================================================================================== */
const APP_reportecierre = (function () {
  /**
   * Reporte cierre · aplicación web de Google Apps Script.
   * Sirve la app (Index.html) y le da acceso a Google Drive (modelos .json y exportaciones Excel)
   * y a Gmail (borradores de solicitud de facturación).
   */
  const FOLDER_NAME = 'Reporte cierre';
  // Para que todo el equipo trabaje en la misma carpeta (por ejemplo, en una Unidad compartida), pega aquí su ID:
  // es la parte final de la dirección de la carpeta en Drive (…/folders/<ID>). Vacío = carpeta «Reporte cierre» en el Drive de cada usuario.
  const FOLDER_ID = '';

  function doGet() {
    return HtmlService.createHtmlOutputFromFile('Index')
      .setTitle('Reporte cierre')
      .addMetaTag('viewport', 'width=device-width, initial-scale=1');
  }

  // carpeta de la app (la indicada en FOLDER_ID o, si no, una con su nombre que se crea la primera vez)
  function folder_() {
    if (FOLDER_ID) return DriveApp.getFolderById(FOLDER_ID);
    const it = DriveApp.getFoldersByName(FOLDER_NAME);
    return it.hasNext() ? it.next() : DriveApp.createFolder(FOLDER_NAME);
  }
  const stamp_ = f => f.getLastUpdated().toISOString();

  // modelos guardados (.json), los más recientes primero
  function listModels() {
    const out = [], it = folder_().getFiles();
    while (it.hasNext()) {
      const f = it.next();
      if (/\.json$/i.test(f.getName())) out.push({id: f.getId(), name: f.getName(), updated: stamp_(f)});
    }
    return out.sort((a, b) => b.updated.localeCompare(a.updated));
  }

  // navegador de carpetas para «Guardar como…» y «Abrir»: id '' = carpeta de la aplicación, 'root' = Mi unidad,
  // 'shared' = Compartido conmigo, o el id de una carpeta. Devuelve la ruta, las subcarpetas y los modelos (.json)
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

  // guarda el modelo. Si ya tiene archivo lo sobrescribe, salvo que otra persona lo haya guardado después de que
  // este usuario lo abriera (expected = fecha de modificación que conocía): entonces avisa sin guardar.
  // Los archivos nuevos se crean en folderId («Guardar como…») o, si no se indica, en la carpeta de la aplicación.
  // keepVer: además se guarda una copia en la carpeta «Versiones» (se conservan las 10 últimas de cada modelo).
  function saveModel(name, content, id, expected, folderId, keepVer) {
    name = /\.json$/i.test(name) ? name : name + '.json';
    const lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      if (id) {
        let f = null;
        try { f = DriveApp.getFileById(id); } catch (e) { f = null; }   // el archivo ya no existe: se crea otro
        if (f && !f.isTrashed()) {
          if (expected && stamp_(f) !== expected) return {conflict: true, id: id, name: f.getName(), updated: stamp_(f)};
          if (!canEdit_(id)) return {readonly: true, id: id, name: f.getName()};   // compartido solo para ver: no se toca
          f.setContent(content);
          if (f.getName() !== name) f.setName(name);
          f = DriveApp.getFileById(id);
          if (keepVer) keepVersion_(id, name, content);
          return {id: id, name: f.getName(), updated: stamp_(f)};
        }
      }
      const dest = folderById_(folderId);
      const f = dest.createFile(name, content, 'application/json');
      if (keepVer) keepVersion_(f.getId(), name, content);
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

  // ---------- carpeta de archivos de origen de Reporte cierre ----------
  const READING_RE_ = /\.(xlsx|xlsm|xls|csv|tsv|txt)$/i;
  // archivos de origen de una carpeta y de todas sus subcarpetas (Excel, CSV u hojas de cálculo de Google),
  // los más antiguos primero; el nombre lleva la ruta dentro de la carpeta (p. ej. «2024/feb.xlsx»)
  function listReadings(folderId) {
    const root = DriveApp.getFolderById(folderId), out = [], seen = {};
    const walk = (f, path, depth) => {
      if (depth > 10 || seen[f.getId()]) return;   // límite de profundidad y protección ante carpetas repetidas
      seen[f.getId()] = true;
      const it = f.getFiles();
      while (it.hasNext() && out.length < 1000) {
        const x = it.next();
        if (x.isTrashed()) continue;
        if (READING_RE_.test(x.getName()) || x.getMimeType() === MimeType.GOOGLE_SHEETS)
          out.push({id: x.getId(), name: path + x.getName(), mime: x.getMimeType(), updated: stamp_(x)});
      }
      const sub = f.getFolders();
      while (sub.hasNext() && out.length < 1000) { const d = sub.next(); if (!d.isTrashed()) walk(d, path + d.getName() + '/', depth + 1); }
    };
    walk(root, '', 0);
    return {name: root.getName(), files: out.sort((a, b) => a.updated.localeCompare(b.updated))};
  }
  // contenido de varios archivos en base64 (las hojas de Google se exportan a .xlsx)
  function getReadings(ids) {
    return ids.map(id => {
      try {
        const f = DriveApp.getFileById(id);
        let blob;
        if (f.getMimeType() === MimeType.GOOGLE_SHEETS) {
          blob = UrlFetchApp.fetch('https://docs.google.com/spreadsheets/d/' + id + '/export?format=xlsx',
            {headers: {Authorization: 'Bearer ' + ScriptApp.getOAuthToken()}}).getBlob();
        } else blob = f.getBlob();
        return {id: id, name: f.getName(), updated: stamp_(f), b64: Utilities.base64Encode(blob.getBytes())};
      } catch (e) { return {id: id, error: e.message}; }
    });
  }

  // ---------- versiones de los modelos ----------
  // carpeta «Versiones» de la aplicación con una subcarpeta por modelo (con el id de su archivo como nombre y su nombre en la descripción)
  const VERSIONS_ = 10;
  function verFolder_(id, create) {
    const root = folder_(), it = root.getFoldersByName('Versiones');
    const vf = it.hasNext() ? it.next() : create ? root.createFolder('Versiones') : null;
    if (!vf) return null;
    const sub = vf.getFoldersByName(id);
    return sub.hasNext() ? sub.next() : create ? vf.createFolder(id) : null;
  }
  function versionFiles_(d) {
    const out = [], it = d.getFiles();
    while (it.hasNext()) { const f = it.next(); if (!f.isTrashed()) out.push(f); }
    return out.sort((a, b) => b.getDateCreated() - a.getDateCreated());
  }
  // copia del contenido recién guardado; las más antiguas que las 10 últimas van a la papelera
  function keepVersion_(id, name, content) {
    const d = verFolder_(id, true), ts = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH.mm.ss');
    d.setDescription(name);
    d.createFile(name.replace(/\.json$/i, '') + ' · ' + ts + '.json', content, 'application/json');
    versionFiles_(d).slice(VERSIONS_).forEach(f => f.setTrashed(true));
  }
  // versiones guardadas de un modelo, la más reciente primero (at = fecha de guardado; name = nombre del modelo dentro del archivo)
  function listVersions(id) {
    const d = verFolder_(id, false);
    if (!d) return [];
    return versionFiles_(d).slice(0, VERSIONS_).map(f => {
      let name = '';
      try { name = JSON.parse(f.getBlob().getDataAsString('UTF-8')).name || ''; } catch (e) {}
      return {id: f.getId(), at: f.getDateCreated().toISOString(), size: f.getSize(), name: name};
    });
  }
  function loadVersion(vid) {
    const f = DriveApp.getFileById(vid);
    return {content: f.getBlob().getDataAsString('UTF-8'), at: f.getDateCreated().toISOString()};
  }

  // exporta a Hojas de cálculo (target 'sheets', a partir de un .xlsx) o a Presentaciones (target 'slides', a partir de un .pptx):
  // sube el archivo a la carpeta pidiendo a Drive que lo convierta al formato de Google, y devuelve su dirección
  function saveConverted(name, base64, mime, target) {
    const gm = target === 'slides' ? 'application/vnd.google-apps.presentation' : 'application/vnd.google-apps.spreadsheet';
    const meta = {name: name, mimeType: gm, parents: [folder_().getId()]};
    const b = 'suite-panel-' + Utilities.getUuid();
    const pre = '--' + b + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + JSON.stringify(meta) + '\r\n--' + b + '\r\nContent-Type: ' + mime + '\r\n\r\n';
    const payload = Utilities.newBlob(pre).getBytes().concat(Utilities.base64Decode(base64)).concat(Utilities.newBlob('\r\n--' + b + '--').getBytes());
    const res = UrlFetchApp.fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id,webViewLink', {
      method: 'post', contentType: 'multipart/related; boundary=' + b, payload: payload,
      headers: {Authorization: 'Bearer ' + ScriptApp.getOAuthToken()}, muteHttpExceptions: true});
    const out = JSON.parse(res.getContentText() || '{}');
    if (res.getResponseCode() >= 300 || !out.id) throw new Error((out.error && out.error.message) || 'Drive no ha podido convertir el archivo (' + res.getResponseCode() + ')');
    return out.webViewLink || 'https://drive.google.com/open?id=' + out.id;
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
  // dirección para abrir un archivo de la nube: la de la suite (?app=reportecierre&doc=…) o la de esta app (?doc=…)
  function docLink_(id) {
    const base = typeof hubUrl_ === 'function' ? hubUrl_() + '?app=reportecierre&' : ScriptApp.getService().getUrl() + '?';
    return base + 'doc=' + encodeURIComponent(id);
  }
  // aviso por correo al compartir: lo envía la cuenta de quien comparte, con el enlace al archivo
  function shareMail(to, name, id, role, message, lang) {
    to = (Array.isArray(to) ? to : String(to || '').split(/[,;\s]+/)).map(x => String(x).trim()).filter(x => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x));
    if (!to.length) return 0;
    const en = lang && lang !== 'es', me = Session.getActiveUser().getEmail(), link = docLink_(id), app = en ? 'Closing report' : 'Reporte cierre';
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

  // Configuración y comentarios IA por usuario.
  function prompt_(data, lang) {
    return lang === 'en'
      ? 'You are a management control analyst commenting on a monthly closing report from the tables provided. Write one concise summary paragraph followed by 4–8 bullet points, each beginning "- ". Use the figures and formatting in the tables, and describe variances against the compared month when present. Do not invent causes or facts; report only what the data supports. Plain text only. Respond in English.'
      : 'Eres analista de control de gestión y comentas un reporte de cierre mensual a partir de los cuadros proporcionados. Escribe un párrafo breve de resumen seguido de 4–8 viñetas, cada una iniciada por «- ». Usa las cifras y su formato tal como aparecen en los cuadros, e indica las variaciones frente al mes comparado cuando estén disponibles. No inventes causas ni hechos; limita las conclusiones a lo que muestran los datos. Texto plano. Responde en español.';
  }
  function aiPrompt(payload,lang){const d=typeof payload==='string'?JSON.parse(payload):payload;return {system:prompt_(d,lang),user:'Resumen JSON del cierre:\n'+JSON.stringify(d)};}
  /* @@ai-start */
  /* Configuración y llamadas comunes de IA. */
  function aiCfg_(){const up=PropertiesService.getUserProperties();let c={};try{c=JSON.parse(up.getProperty('ai_cfg')||'{}')||{};}catch(e){}c.p=c.p||{};return c;}
  function aiConfig(){const c=aiCfg_(),sp=PropertiesService.getScriptProperties(),sk=sp.getProperty('GEMINI_API_KEY')||'',p={};['gemini','daisei'].forEach(k=>{const x=c.p[k]||{},own=!!x.key,via=x.via==='browser'?'browser':'server';p[k]={name:x.name||(k==='gemini'?'Gemini':'Daisei'),url:x.url||(k==='gemini'?'https://generativelanguage.googleapis.com':''),model:x.model||'',auth:x.auth||'bearer',via,hasOwnKey:own,hasKey:!!(own||(k==='gemini'&&sk&&via==='server')),keyTail:own?String(x.key).slice(-4):''};});return {def:c.def==='daisei'?'daisei':'gemini',p,ready:{gemini:!!(p.gemini.via==='browser'?p.gemini.hasOwnKey:p.gemini.hasKey),daisei:!!(p.daisei.url&&(p.daisei.via==='browser'?p.daisei.hasOwnKey:p.daisei.hasKey))}};}
  function aiSaveConfig(cfgJson){const n=typeof cfgJson==='string'?JSON.parse(cfgJson):cfgJson,c=aiCfg_();c.def=n.def==='daisei'?'daisei':'gemini';['gemini','daisei'].forEach(k=>{const x=n.p&&n.p[k]||{},old=c.p[k]||{},y=Object.assign({},old,x);if(x.key==='-')delete y.key;else if(!x.key)y.key=old.key||'';y.auth=['bearer','api-key','x-api-key'].includes(y.auth)?y.auth:'bearer';y.via=y.via==='browser'?'browser':'server';if(k==='daisei'&&y.url&&!/^https:\/\//i.test(y.url))throw new Error('La URL de Daisei debe empezar por https://');c.p[k]=y;});PropertiesService.getUserProperties().setProperty('ai_cfg',JSON.stringify(c));return aiConfig();}
  function aiBrowserKey(provider){const c=aiCfg_(),x=c.p[provider]||{};if(x.via!=='browser')throw new Error('Este proveedor está configurado para llamarse desde el servidor');if(!x.key)throw new Error('No hay clave propia configurada para este proveedor');return x.key;}
  function aiChat(provider,system,user,opts){opts=opts||{};const c=aiCfg_(),name=provider||c.def,x=c.p[name]||{},sp=PropertiesService.getScriptProperties(),key=x.key||(name==='gemini'?sp.getProperty('GEMINI_API_KEY'):'');if(!key)throw new Error('Falta la clave de '+(x.name||name)+'. Configúrala en ⋯ › Configurar IA… (o en la Suite: menú › Inteligencia artificial…).');if(x.via==='browser')throw new Error('Este proveedor está configurado para llamarse desde el navegador');let r,code,body,o={};if(name==='daisei'){const h={};h[x.auth==='api-key'?'api-key':x.auth==='x-api-key'?'x-api-key':'Authorization']=x.auth==='api-key'||x.auth==='x-api-key'?key:'Bearer '+key;try{r=UrlFetchApp.fetch(x.url,{method:'post',contentType:'application/json',headers:h,payload:JSON.stringify({model:x.model||undefined,messages:[{role:'system',content:system},{role:'user',content:user}],temperature:.3,max_tokens:4000}),muteHttpExceptions:true});}catch(e){throw new Error(String(e.message||e).replaceAll(key,'[oculta]'));}code=r.getResponseCode();body=r.getContentText()||'';try{o=JSON.parse(body);}catch(e){}if(code>=300)throw new Error('Daisei devolvió '+code+': '+String(o.error&&o.error.message||body.slice(0,300)).replaceAll(key,'[oculta]'));const z=o.choices&&o.choices[0]||{},text=z.message&&z.message.content||z.text||o.output_text||o.text||o.response||o.content||'';if(!text)throw new Error('Daisei devolvió una respuesta vacía');return {text:String(text).trim(),provider:name,model:x.model||''};}
  const model=String(x.model||sp.getProperty('GEMINI_MODEL')||'gemini-2.5-flash').replace(/^models\//,''),api='https://generativelanguage.googleapis.com/v1beta/models/',cache=CacheService.getScriptCache(),cands=[x.model||sp.getProperty('GEMINI_MODEL'),cache.get('gemini_ok_model'),'gemini-2.5-flash','gemini-flash-latest','gemini-2.5-flash-lite','gemini-flash-lite-latest','gemini-2.0-flash','gemini-2.0-flash-lite'].filter(Boolean).map(m=>String(m).replace(/^models\//,''));let used='',res=null,noQuota=[];for(let i=0,calls=0;calls<10&&i<cands.length;i++){const m=cands[i];if(cands.indexOf(m)!==i)continue;calls++;r=UrlFetchApp.fetch(api+encodeURIComponent(m)+':generateContent',{method:'post',contentType:'application/json',headers:{'x-goog-api-key':key},payload:JSON.stringify({systemInstruction:{parts:[{text:system}]},contents:[{role:'user',parts:[...(opts.files||[]).map(f=>({inlineData:{mimeType:f.mime,data:f.b64}})),{text:user}]}],generationConfig:{temperature:.3,...(opts.think&&/^gemini-(2\.5|[3-9])/.test(m)?{maxOutputTokens:32768,thinkingConfig:/^gemini-2\.5/.test(m)?{thinkingBudget:Math.min(24576,Math.max(1024,+opts.budget||8192))}:{thinkingLevel:(+opts.budget||8192)>=8192?'high':'low'}}:{maxOutputTokens:8192,...(/^gemini-2\.5/.test(m)?{thinkingConfig:{thinkingBudget:0}}:/^gemini-[3-9]/.test(m)?{thinkingConfig:{thinkingLevel:'low'}}:{})})}}),muteHttpExceptions:true});code=r.getResponseCode();body=r.getContentText()||'';used=m;res=r;if(!(code===404||(code===429&&/limit:\s*0\b/.test(body))||(code===400&&/not (found|supported)/i.test(body))||(code===400&&opts.think&&/think|token/i.test(body))))break;if(code===429)noQuota.push(m);}if(res&&res.getResponseCode()<300)cache.put('gemini_ok_model',used,21600);if(res&&noQuota.length&&res.getResponseCode()===429&&/limit:\s*0\b/.test(res.getContentText()||''))throw new Error('Tu clave de Gemini no tiene cuota gratuita para los modelos disponibles.');code=res.getResponseCode();body=res.getContentText()||'';try{o=JSON.parse(body);}catch(e){}if(code>=300)throw new Error('Gemini no pudo generar la respuesta ('+code+'): '+(code===400&&opts.think&&/think|token/i.test(body)?'el modelo no admite «Pensar más» con estos límites; desmárcalo y vuelve a pedirlo. ':'')+String(o.error&&o.error.message||'error del servicio').replaceAll(key,'[oculta]'));const cand=o.candidates&&o.candidates[0],text=cand&&cand.content&&cand.content.parts&&cand.content.parts.map(p=>p.text||'').join('').trim();if(!text)throw new Error('Gemini devolvió una respuesta vacía');return {text,provider:name,model:used||model};}
  function aiTest(provider){const p=aiConfig().p[provider];if(p.via==='browser')return true;return aiChat(provider,'Responde solo: OK','Prueba de conexión',{test:true});}
  /* @@ai-end */

  return {listModels: listModels, browse: browse, loadModel: loadModel, saveModel: saveModel, saveFile: saveFile, listReadings: listReadings, getReadings: getReadings, listVersions: listVersions, loadVersion: loadVersion, saveConverted: saveConverted, translateTexts: translateTexts, storeUrl: storeUrl, shareMail: shareMail, aiPrompt: aiPrompt, aiConfig: aiConfig, aiSaveConfig: aiSaveConfig, aiBrowserKey: aiBrowserKey, aiChat: aiChat, aiTest: aiTest};
})();


/* ======================================================================================================
 * Modelo interpretación · servidor (de interpretacion/apps-script/Code.gs)
 * ====================================================================================================== */
const APP_interpretacion = (function () {
  /** Modelo interpretación · aplicación web de Google Apps Script. */
  const FOLDER_NAME='Modelo interpretación'; const FOLDER_ID='';
  function doGet(){return HtmlService.createHtmlOutputFromFile('Index').setTitle('Modelo interpretación').addMetaTag('viewport','width=device-width, initial-scale=1');}
  function folder_(){if(FOLDER_ID)return DriveApp.getFolderById(FOLDER_ID);const it=DriveApp.getFoldersByName(FOLDER_NAME);return it.hasNext()?it.next():DriveApp.createFolder(FOLDER_NAME);}
  // ---------- almacén en la nube de la Suite Financiera (suite/store, ver su LEEME.md) ----------
  // Con su dirección, la app guarda sola en la nube, pregunta qué archivo abrir y comparte con aviso por correo; vacía = Google Drive.
  // (Dentro de la suite manda SUITE_STORE_URL de suite/server.gs.)
  const STORE_URL = 'https://script.google.com/macros/s/AKfycbytU9udhe_8KJvU_dejsmbmE81vtMIZOd7VA3B3iUfx-OqDrN_HtQMkYS0bdA8W7AzG/exec';
  function storeUrl() { return (typeof SUITE_STORE_URL !== 'undefined' && SUITE_STORE_URL) || STORE_URL || ''; }
  // dirección para abrir un archivo de la nube: la de la suite (?app=interpretacion&doc=…) o la de esta app (?doc=…)
  function docLink_(id) {
    const base = typeof hubUrl_ === 'function' ? hubUrl_() + '?app=interpretacion&' : ScriptApp.getService().getUrl() + '?';
    return base + 'doc=' + encodeURIComponent(id);
  }
  // aviso por correo al compartir: lo envía la cuenta de quien comparte, con el enlace al archivo
  function shareMail(to, name, id, role, message, lang) {
    to = (Array.isArray(to) ? to : String(to || '').split(/[,;\s]+/)).map(x => String(x).trim()).filter(x => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x));
    if (!to.length) return 0;
    const en = lang && lang !== 'es', me = Session.getActiveUser().getEmail(), link = docLink_(id), app = en ? 'Interpretation model' : 'Modelo interpretación';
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


  /* @@ai-start */
  /* Configuración y llamadas comunes de IA. */
  function aiCfg_(){const up=PropertiesService.getUserProperties();let c={};try{c=JSON.parse(up.getProperty('ai_cfg')||'{}')||{};}catch(e){}c.p=c.p||{};return c;}
  function aiConfig(){const c=aiCfg_(),sp=PropertiesService.getScriptProperties(),sk=sp.getProperty('GEMINI_API_KEY')||'',p={};['gemini','daisei'].forEach(k=>{const x=c.p[k]||{},own=!!x.key,via=x.via==='browser'?'browser':'server';p[k]={name:x.name||(k==='gemini'?'Gemini':'Daisei'),url:x.url||(k==='gemini'?'https://generativelanguage.googleapis.com':''),model:x.model||'',auth:x.auth||'bearer',via,hasOwnKey:own,hasKey:!!(own||(k==='gemini'&&sk&&via==='server')),keyTail:own?String(x.key).slice(-4):''};});return {def:c.def==='daisei'?'daisei':'gemini',p,ready:{gemini:!!(p.gemini.via==='browser'?p.gemini.hasOwnKey:p.gemini.hasKey),daisei:!!(p.daisei.url&&(p.daisei.via==='browser'?p.daisei.hasOwnKey:p.daisei.hasKey))}};}
  function aiSaveConfig(cfgJson){const n=typeof cfgJson==='string'?JSON.parse(cfgJson):cfgJson,c=aiCfg_();c.def=n.def==='daisei'?'daisei':'gemini';['gemini','daisei'].forEach(k=>{const x=n.p&&n.p[k]||{},old=c.p[k]||{},y=Object.assign({},old,x);if(x.key==='-')delete y.key;else if(!x.key)y.key=old.key||'';y.auth=['bearer','api-key','x-api-key'].includes(y.auth)?y.auth:'bearer';y.via=y.via==='browser'?'browser':'server';if(k==='daisei'&&y.url&&!/^https:\/\//i.test(y.url))throw new Error('La URL de Daisei debe empezar por https://');c.p[k]=y;});PropertiesService.getUserProperties().setProperty('ai_cfg',JSON.stringify(c));return aiConfig();}
  function aiBrowserKey(provider){const c=aiCfg_(),x=c.p[provider]||{};if(x.via!=='browser')throw new Error('Este proveedor está configurado para llamarse desde el servidor');if(!x.key)throw new Error('No hay clave propia configurada para este proveedor');return x.key;}
  function aiChat(provider,system,user,opts){opts=opts||{};const c=aiCfg_(),name=provider||c.def,x=c.p[name]||{},sp=PropertiesService.getScriptProperties(),key=x.key||(name==='gemini'?sp.getProperty('GEMINI_API_KEY'):'');if(!key)throw new Error('Falta la clave de '+(x.name||name)+'. Configúrala en ⋯ › Configurar IA… (o en la Suite: menú › Inteligencia artificial…).');if(x.via==='browser')throw new Error('Este proveedor está configurado para llamarse desde el navegador');let r,code,body,o={};if(name==='daisei'){const h={};h[x.auth==='api-key'?'api-key':x.auth==='x-api-key'?'x-api-key':'Authorization']=x.auth==='api-key'||x.auth==='x-api-key'?key:'Bearer '+key;try{r=UrlFetchApp.fetch(x.url,{method:'post',contentType:'application/json',headers:h,payload:JSON.stringify({model:x.model||undefined,messages:[{role:'system',content:system},{role:'user',content:user}],temperature:.3,max_tokens:4000}),muteHttpExceptions:true});}catch(e){throw new Error(String(e.message||e).replaceAll(key,'[oculta]'));}code=r.getResponseCode();body=r.getContentText()||'';try{o=JSON.parse(body);}catch(e){}if(code>=300)throw new Error('Daisei devolvió '+code+': '+String(o.error&&o.error.message||body.slice(0,300)).replaceAll(key,'[oculta]'));const z=o.choices&&o.choices[0]||{},text=z.message&&z.message.content||z.text||o.output_text||o.text||o.response||o.content||'';if(!text)throw new Error('Daisei devolvió una respuesta vacía');return {text:String(text).trim(),provider:name,model:x.model||''};}
  const model=String(x.model||sp.getProperty('GEMINI_MODEL')||'gemini-2.5-flash').replace(/^models\//,''),api='https://generativelanguage.googleapis.com/v1beta/models/',cache=CacheService.getScriptCache(),cands=[x.model||sp.getProperty('GEMINI_MODEL'),cache.get('gemini_ok_model'),'gemini-2.5-flash','gemini-flash-latest','gemini-2.5-flash-lite','gemini-flash-lite-latest','gemini-2.0-flash','gemini-2.0-flash-lite'].filter(Boolean).map(m=>String(m).replace(/^models\//,''));let used='',res=null,noQuota=[];for(let i=0,calls=0;calls<10&&i<cands.length;i++){const m=cands[i];if(cands.indexOf(m)!==i)continue;calls++;r=UrlFetchApp.fetch(api+encodeURIComponent(m)+':generateContent',{method:'post',contentType:'application/json',headers:{'x-goog-api-key':key},payload:JSON.stringify({systemInstruction:{parts:[{text:system}]},contents:[{role:'user',parts:[...(opts.files||[]).map(f=>({inlineData:{mimeType:f.mime,data:f.b64}})),{text:user}]}],generationConfig:{temperature:.3,...(opts.think&&/^gemini-(2\.5|[3-9])/.test(m)?{maxOutputTokens:32768,thinkingConfig:/^gemini-2\.5/.test(m)?{thinkingBudget:Math.min(24576,Math.max(1024,+opts.budget||8192))}:{thinkingLevel:(+opts.budget||8192)>=8192?'high':'low'}}:{maxOutputTokens:8192,...(/^gemini-2\.5/.test(m)?{thinkingConfig:{thinkingBudget:0}}:/^gemini-[3-9]/.test(m)?{thinkingConfig:{thinkingLevel:'low'}}:{})})}}),muteHttpExceptions:true});code=r.getResponseCode();body=r.getContentText()||'';used=m;res=r;if(!(code===404||(code===429&&/limit:\s*0\b/.test(body))||(code===400&&/not (found|supported)/i.test(body))||(code===400&&opts.think&&/think|token/i.test(body))))break;if(code===429)noQuota.push(m);}if(res&&res.getResponseCode()<300)cache.put('gemini_ok_model',used,21600);if(res&&noQuota.length&&res.getResponseCode()===429&&/limit:\s*0\b/.test(res.getContentText()||''))throw new Error('Tu clave de Gemini no tiene cuota gratuita para los modelos disponibles.');code=res.getResponseCode();body=res.getContentText()||'';try{o=JSON.parse(body);}catch(e){}if(code>=300)throw new Error('Gemini no pudo generar la respuesta ('+code+'): '+(code===400&&opts.think&&/think|token/i.test(body)?'el modelo no admite «Pensar más» con estos límites; desmárcalo y vuelve a pedirlo. ':'')+String(o.error&&o.error.message||'error del servicio').replaceAll(key,'[oculta]'));const cand=o.candidates&&o.candidates[0],text=cand&&cand.content&&cand.content.parts&&cand.content.parts.map(p=>p.text||'').join('').trim();if(!text)throw new Error('Gemini devolvió una respuesta vacía');return {text,provider:name,model:used||model};}
  function aiTest(provider){const p=aiConfig().p[provider];if(p.via==='browser')return true;return aiChat(provider,'Responde solo: OK','Prueba de conexión',{test:true});}
  /* @@ai-end */
  function saveFile(name,base64,mime){const blob=Utilities.newBlob(Utilities.base64Decode(base64),mime,name);return folder_().createFile(blob).getUrl();}

  // ---------- banco de correcciones de la IA (por usuario, en sus propiedades de usuario; troceado: ~9 KB por propiedad) ----------
  function interpBank(){const p=PropertiesService.getUserProperties(),n=+(p.getProperty('interp_bank_n')||0);let s='';for(let i=0;i<n;i++)s+=p.getProperty('interp_bank_'+i)||'';return s||'[]';}
  function interpBankSave(json){json=String(json||'[]');JSON.parse(json);if(json.length>60000)throw new Error('El banco de correcciones es demasiado grande / The corrections bank is too large');const p=PropertiesService.getUserProperties(),old=+(p.getProperty('interp_bank_n')||0),parts=[];for(let i=0;i<json.length;i+=3000)parts.push(json.slice(i,i+3000));const o={interp_bank_n:String(parts.length)};parts.forEach((x,i)=>{o['interp_bank_'+i]=x;});p.setProperties(o);for(let i=parts.length;i<old||p.getProperty('interp_bank_'+i)!=null;i++)p.deleteProperty('interp_bank_'+i);return parts.length;}

  return {storeUrl: storeUrl, shareMail: shareMail, aiConfig: aiConfig, aiSaveConfig: aiSaveConfig, aiBrowserKey: aiBrowserKey, aiChat: aiChat, aiTest: aiTest, saveFile: saveFile, interpBank: interpBank, interpBankSave: interpBankSave};
})();
