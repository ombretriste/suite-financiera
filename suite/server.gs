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
