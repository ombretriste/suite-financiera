/* Suite Financiera · cliente del almacén en la nube (suite/store/cloud.js).
 * Lo meten los build.py en las versiones de Apps Script de las apps (suite e individuales); las versiones HTML locales no lo llevan.
 * Habla con el almacén (suite/store, otra aplicación web) a través de una ventana invisible y postMessage, y pone la interfaz:
 * diálogo «Abrir» (mis archivos / compartidos conmigo / nuevo / abrir .json), guardado automático, «Compartir», «Versiones»
 * y aviso de quién más está editando. Con ?cloudmock en la dirección funciona sin Google (simulado en el navegador). */
window.SuiteCloud = (function () {
  'use strict';
  let C = null;                 // configuración que pasa la app (ver init)
  let port = null, mock = false, ready = null, seq = 0;
  const pend = {};
  let userOpen = false, email = '', doc = null, timer = null, pendingContent = null, connErr = '', connecting = false, starting = false, saving = false, again = false, err = '', others = [], pingT = null, lastSaved = null;
  const session = Math.random().toString(36).slice(2, 10);
  const L = (es, en) => C && C.L ? C.L(es, en) : es;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

  /* ---------- transporte ---------- */
  window.addEventListener('message', ev => {
    const d = ev.data; if (!d || typeof d !== 'object') return;
    if (d.t === 'suite-store-ready' && !port && ready && ready.wait){ port = ev.source; ready.ok(); }
    if (d.t === 'suite-store-res' && pend[d.id] && ev.source === port){ const p = pend[d.id]; delete pend[d.id]; d.ok ? p.res(d.result) : p.rej(new Error(d.error || 'Error')); }
  });
  function connect(url){
    if (ready) return ready.p;
    let ok, ko; const p = new Promise((a, b) => { ok = a; ko = b; });
    ready = {p, ok, wait:true};
    if (url === 'mock'){ mock = true; ready.wait = false; ok(); return p; }
    const f = document.createElement('iframe'); f.src = url; f.title = 'store'; f.setAttribute('aria-hidden', 'true');
    f.style.cssText = 'position:fixed;width:1px;height:1px;left:-10px;top:-10px;border:0;opacity:0;pointer-events:none';
    document.body.appendChild(f);
    const t = setTimeout(() => { ready.wait = false; ko(new Error(L('El almacén en la nube no responde', 'The cloud store does not respond'))); }, 20000);
    p.then(() => clearTimeout(t), () => {});
    return p;
  }
  function call(fn, ...args){ return callT(90000, fn, ...args); }
  // pase firmado por la app (C.ticket): solo hace falta cuando el almacén no sabe quién eres (cuenta de Gmail ajena);
  // se pide la primera vez que contesta NO_USER y se reutiliza durante 50 minutos
  let tk = '', tkAt = 0;
  async function callT(ms, fn, ...args){
    try{ return await callT1(ms, fn, args); }
    catch(e){
      if (!/NO_USER/.test((e && e.message) || '') || !(C && C.ticket) || (tk && Date.now() - tkAt < 3e6)) throw e;
      try{ tk = (await C.ticket()) || ''; tkAt = Date.now(); }catch(x){ throw e; }
      if (!tk) throw e;
      return callT1(ms, fn, args);
    }
  }
  async function callT1(ms, fn, args){
    if (mock) return new Promise((res, rej) => setTimeout(() => { try{ res(JSON.parse(JSON.stringify(MOCK[fn](...args)))); }catch(e){ rej(e); } }, 120));
    const until = Date.now() + 30000;
    while ((starting || connecting) && !ready && !port && Date.now() < until) await new Promise(r => setTimeout(r, 50));
    if (!port && ready && ready.wait) await ready.p;   // mientras conecta, la llamada espera (la ventana de archivos ya puede estar abierta)
    if (!port) throw new Error(L('Sin conexión con el almacén', 'Not connected to the store'));
    return new Promise((res, rej) => { const id = ++seq; pend[id] = {res, rej}; port.postMessage({t:'suite-store-req', id, fn, args, tk}, '*');
      setTimeout(() => { if (pend[id]){ delete pend[id]; rej(new Error(L('El almacén no ha contestado a tiempo', 'The store did not answer in time'))); } }, ms); });
  }

  /* ---------- simulación local (?cloudmock): mismas reglas que suite/store/Code.gs ---------- */
  const MK = 'suitecloud-mock';
  const mUser = () => { try{ return localStorage.getItem(MK + '-user') || 'yo@empresa.com'; }catch(e){ return 'yo@empresa.com'; } };
  const mGet = () => { try{ return JSON.parse(localStorage.getItem(MK) || '') || {docs:{}, files:{}, vers:{}}; }catch(e){ return {docs:{}, files:{}, vers:{}}; } };
  const mPut = o => { try{ localStorage.setItem(MK, JSON.stringify(o)); }catch(e){} };
  const roleOf = (m, e) => !m ? '' : m.owner === e ? 'owner' : m.editors.includes(e) ? 'editor' : m.viewers.includes(e) ? 'viewer' : '';
  const need = (m, e, min) => { const r = roleOf(m, e), k = {viewer:1, editor:2, owner:3}; if (!m) throw new Error('NOT_FOUND'); if (!r || k[r] < k[min]) throw new Error(min === 'owner' ? 'Solo el propietario puede hacer esto' : r ? 'Solo tienes permiso de lectura' : 'NO_ACCESS'); return r; };
  const pub = (m, e) => ({id:m.id, app:m.app, name:m.name, owner:m.owner, editors:m.editors, viewers:m.viewers, role:roleOf(m, e), created:m.created, updated:m.updated, updatedBy:m.updatedBy, rev:m.rev, size:m.size});
  const snap = (o, m, c, e) => { (o.vers[m.id] = o.vers[m.id] || []).unshift({vid:'v' + Date.now() + Math.random().toString(36).slice(2, 5), at:new Date().toISOString(), by:e, size:c.length, c}); m.lastSnap = new Date().toISOString(); };
  const MOCK = {
    whoami: () => ({email:mUser()}),
    list: app => { const e = mUser(), o = mGet(); return {email:e, docs:Object.values(o.docs).filter(m => m.app === app && roleOf(m, e)).map(m => pub(m, e)).sort((a, b) => b.updated.localeCompare(a.updated))}; },
    listAll: () => { const e = mUser(), o = mGet(); return {email:e, docs:Object.values(o.docs).filter(m => roleOf(m, e)).map(m => Object.assign(pub(m, e), {drive:{file:'https://drive.google.com/file/d/mock/view', folder:'https://drive.google.com/drive/folders/mock', path:'Suite Financiera · Almacén'}})).sort((a, b) => b.updated.localeCompare(a.updated))}; },
    create: (app, name, content) => { const e = mUser(), o = mGet(), id = 'd' + Date.now().toString(36), t = new Date().toISOString();
      const m = {id, app, name:name || 'Sin nombre', owner:e, editors:[], viewers:[], created:t, updated:t, updatedBy:e, rev:1, size:content.length};
      o.docs[id] = m; o.files[id] = content; snap(o, m, content, e); m.lastSession = ''; mPut(o); return pub(m, e); },
    open: id => { const e = mUser(), o = mGet(), m = o.docs[id]; need(m, e, 'viewer'); return {doc:pub(m, e), content:o.files[id]}; },
    save: (id, content, rev, name, ses, force) => { const e = mUser(), o = mGet(), m = o.docs[id]; need(m, e, 'editor');
      if (!force && rev && m.rev !== rev) return {conflict:true, doc:pub(m, e)};
      o.files[id] = content; m.rev++; m.updated = new Date().toISOString(); m.updatedBy = e; m.size = content.length; if (name) m.name = name;
      if (ses !== m.lastSession || Date.now() - new Date(m.lastSnap).getTime() > 30 * 6e4){ snap(o, m, content, e); m.lastSession = ses; }
      mPut(o); return {doc:pub(m, e)}; },
    rename: (id, name) => { const e = mUser(), o = mGet(), m = o.docs[id]; need(m, e, 'editor'); m.name = name || m.name; mPut(o); return pub(m, e); },
    share: (id, emails, role) => { const e = mUser(), o = mGet(), m = o.docs[id]; need(m, e, 'owner');
      String(emails).split(/[,;\s]+/).map(x => x.trim().toLowerCase()).filter(Boolean).forEach(x => { if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x)) throw new Error('Correo no válido: ' + x); if (x === m.owner) return;
        m.editors = m.editors.filter(y => y !== x); m.viewers = m.viewers.filter(y => y !== x); if (role === 'editor') m.editors.push(x); else if (role === 'viewer') m.viewers.push(x); });
      mPut(o); return pub(m, e); },
    transfer: (id, to) => { const e = mUser(), o = mGet(), m = o.docs[id]; need(m, e, 'owner'); to = to.trim().toLowerCase();
      m.editors = m.editors.filter(y => y !== to); m.viewers = m.viewers.filter(y => y !== to); m.owner = to; m.editors.push(e); mPut(o); return pub(m, e); },
    remove: id => { const e = mUser(), o = mGet(), m = o.docs[id]; const r = need(m, e, 'viewer');
      if (r === 'owner'){ delete o.docs[id]; delete o.files[id]; delete o.vers[id]; } else { m.editors = m.editors.filter(y => y !== e); m.viewers = m.viewers.filter(y => y !== e); }
      mPut(o); return {ok:true, deleted:r === 'owner'}; },
    versions: id => { const e = mUser(), o = mGet(); need(o.docs[id], e, 'viewer'); return (o.vers[id] || []).map(v => ({vid:v.vid, at:v.at, by:v.by, size:v.size})); },
    version: (id, vid) => { const e = mUser(), o = mGet(); need(o.docs[id], e, 'viewer'); const v = (o.vers[id] || []).find(x => x.vid === vid); if (!v) throw new Error('Versión no válida'); return v.c; },
    ping: id => { const e = mUser(), o = mGet(), m = o.docs[id]; need(m, e, 'viewer'); return {others:[], rev:m.rev, updatedBy:m.updatedBy, updated:m.updated}; }
  };

  const ICO_DOC = '<svg viewBox="0 0 40 48" aria-hidden="true"><path d="M5 2h21l10 10v32a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z" fill="var(--panel,#fff)" stroke="currentColor" stroke-width="1.6"/><path d="M26 2v10h10" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M10 22h20M10 28h20M10 34h13" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" opacity=".55"/></svg>';
  const ICO_PPL = '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="6" cy="5.5" r="2.3"/><path d="M1.8 13.5c.4-2.6 2-4 4.2-4s3.8 1.4 4.2 4"/><circle cx="11.5" cy="6.5" r="1.8"/><path d="M11 9.6c1.9 0 3.1 1.2 3.4 3.4"/></svg>';
  /* ---------- estilos de los diálogos (con las variables de color de cada app) ---------- */
  function css(){
    if (document.getElementById('sc-css')) return;
    const s = document.createElement('style'); s.id = 'sc-css';
    s.textContent = `.sc-back{position:fixed;inset:0;z-index:2000;background:rgba(0,0,0,.32);display:flex;align-items:flex-start;justify-content:center;padding:6vh 16px;overflow:auto}
.sc-box{background:var(--panel,#fff);color:var(--ink,#242424);border-radius:8px;box-shadow:0 16px 48px rgba(0,0,0,.28);width:min(760px,100%);padding:18px 20px;font:13px/1.45 "Segoe UI",-apple-system,BlinkMacSystemFont,Arial,sans-serif}
.sc-box.sm{width:min(560px,100%)}
.sc-head{display:flex;align-items:center;gap:10px;margin-bottom:12px}.sc-head h2{margin:0;font-size:17px;font-weight:600}.sc-head .sp{flex:1}
.sc-box button{font:inherit;cursor:pointer;border:1px solid var(--line2,#d1d1d1);background:var(--panel,#fff);color:inherit;border-radius:4px;padding:5px 12px}
.sc-box button:hover{background:var(--hover,#f5f5f5)}.sc-box button.pri{background:var(--accent,#0f6cbd);border-color:var(--accent,#0f6cbd);color:#fff}
.sc-box button.ghost{border-color:transparent;background:transparent}.sc-box button.danger{color:var(--neg,#c50f1f)}.sc-box button[disabled]{opacity:.5;cursor:default}
.sc-tabs{display:flex;gap:4px;border-bottom:1px solid var(--line,#e0e0e0);margin-bottom:10px}.sc-tabs button{border:0;border-bottom:2px solid transparent;border-radius:0;background:transparent;padding:6px 12px}
.sc-tabs button.on{border-bottom-color:var(--accent,#0f6cbd);color:var(--accent,#0f6cbd);font-weight:600}
.sc-box input,.sc-box select,.sc-box textarea{font:inherit;color:inherit;background:var(--input,var(--panel,#fff));border:1px solid var(--line2,#d1d1d1);border-radius:4px;padding:5px 8px;box-sizing:border-box}
.sc-list{max-height:min(46vh,420px);overflow:auto;border:1px solid var(--line,#e0e0e0);border-radius:4px}
.sc-list table{width:100%;border-collapse:collapse}.sc-list th,.sc-list td{padding:7px 10px;border-bottom:1px solid var(--line,#eee);text-align:left;vertical-align:middle}
.sc-list th{font-weight:600;color:var(--muted,#616161);font-size:12px;position:sticky;top:0;background:var(--head,var(--panel,#fafafa))}
.sc-list tr.pick{cursor:pointer}.sc-list tr.pick:hover td{background:var(--hover,#f5f5f5)}.sc-list tr.cur td{background:var(--accent-soft,#ebf3fc)}
.sc-name{font-weight:600}.sc-muted{color:var(--muted,#616161)}.sc-small{font-size:12px}
.sc-foot{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:12px}.sc-foot .sp{flex:1}
.sc-badge{display:inline-block;font-size:11px;padding:1px 7px;border-radius:9px;background:var(--accent-soft,#ebf3fc);color:var(--accent,#0f6cbd);margin-left:6px;font-weight:600}
.sc-row{display:flex;gap:8px;align-items:center;margin:8px 0}.sc-row>input[type=text],.sc-row>input[type=email]{flex:1}
.sc-err{color:var(--neg,#c50f1f);margin:8px 0}
.sc-files{max-height:min(52vh,460px);overflow:auto;padding:2px}
.sc-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(124px,1fr));gap:8px}
.sc-card{position:relative;display:flex;flex-direction:column;align-items:center;gap:3px;padding:12px 8px 10px;border-radius:8px;border:1px solid transparent;cursor:pointer;text-align:center;min-width:0}
.sc-card:hover{background:var(--hover,#f5f5f5);border-color:var(--line,#e0e0e0)}.sc-card.cur{background:var(--accent-soft,#ebf3fc);border-color:var(--accent,#0f6cbd)}
.sc-ico{position:relative;width:46px;height:54px;display:grid;place-items:center;color:var(--accent,#0f6cbd);margin-bottom:4px}.sc-ico svg{width:46px;height:54px}
.sc-new .sc-ico{border:1.6px dashed var(--line2,#c8c8c8);border-radius:6px;font-size:28px;font-weight:300;color:var(--muted,#616161)}.sc-new:hover .sc-ico{border-color:var(--accent,#0f6cbd);color:var(--accent,#0f6cbd)}
.sc-sh{position:absolute;right:-6px;bottom:2px;width:20px;height:20px;border-radius:50%;background:var(--accent,#0f6cbd);display:grid;place-items:center}.sc-sh svg{width:13px;height:13px;fill:none;stroke:#fff;stroke-width:1.5}
.sc-cn{font-weight:600;font-size:12.5px;line-height:1.3;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;word-break:break-word;max-width:100%}
.sc-cd,.sc-co{font-size:11.5px;color:var(--muted,#616161);max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sc-card .sc-badge{margin:2px 0 0}
.sc-box .sc-del{position:absolute;top:4px;right:4px;width:22px;height:22px;padding:0;border:0;border-radius:4px;background:transparent;color:var(--muted,#616161);font-size:11px;line-height:22px;opacity:0}
.sc-card:hover .sc-del{opacity:1}.sc-box .sc-del:hover{background:var(--neg,#c50f1f);color:#fff}.sc-empty{padding:24px;text-align:center;color:var(--muted,#616161)}`;
    document.head.appendChild(s);
  }
  function modal(html, cls){
    css(); close();
    const m = document.createElement('div'); m.className = 'sc-back'; m.id = 'sc-modal';
    m.innerHTML = `<div class="sc-box ${cls || ''}" role="dialog">${html}</div>`;
    // la ventana empieza debajo de la barra de la app: el botón de la suite (⋮⋮⋮), «volver» y los botones de la barra siguen a mano
    try{ const bar = document.querySelector('.appbar') || document.querySelector('header'); const t = bar ? Math.max(0, Math.round(bar.getBoundingClientRect().bottom)) : 0; if (t) m.style.top = t + 'px'; }catch(e){}
    m.addEventListener('mousedown', ev => { if (ev.target === m) close(); });
    m.addEventListener('keydown', ev => { if (ev.key === 'Escape') close(); });
    document.body.appendChild(m); return m;
  }
  function close(){ const m = document.getElementById('sc-modal'); if (m) m.remove(); }
  // ventana propia para preguntar (en lugar de prompt/confirm/alert del navegador, que dentro de Google salen como
  // «Una página insertada en n-…googleusercontent.com dice…»). o: {title, text, input, value, placeholder, ok, cancel, danger, info}
  // → con input, el texto escrito (o null si se cancela); sin input, true/false
  function ask(o){
    return new Promise(res => {
      css();
      const m = document.createElement('div'); m.className = 'sc-back sc-ask'; m.style.zIndex = 2100;
      try{ const bar = document.querySelector('.appbar') || document.querySelector('header'); const t = bar ? Math.max(0, Math.round(bar.getBoundingClientRect().bottom)) : 0; if (t) m.style.top = t + 'px'; }catch(e){}
      m.innerHTML = `<div class="sc-box sm" role="dialog" aria-modal="true"><div class="sc-head"><h2>${esc(o.title || '')}</h2></div>
        ${o.text ? `<p style="margin:0 0 12px">${o.text}</p>` : ''}
        ${o.input ? `<input type="text" class="sc-in" style="width:100%" maxlength="200" value="${esc(o.value || '')}" placeholder="${esc(o.placeholder || '')}">` : ''}
        <div class="sc-foot"><span class="sp"></span>${o.info ? '' : `<button data-k="no">${esc(o.cancel || L('Cancelar', 'Cancel'))}</button>`}<button class="pri" data-k="ok"${o.danger ? ' style="background:var(--neg,#c50f1f);border-color:var(--neg,#c50f1f)"' : ''}>${esc(o.ok || L('Aceptar', 'OK'))}</button></div></div>`;
      const val = () => { const i = m.querySelector('.sc-in'); return i ? i.value.trim() : true; };
      const done = v => { m.remove(); res(v); };
      m.addEventListener('mousedown', ev => { if (ev.target === m) done(o.input ? null : false); });
      m.addEventListener('click', ev => { const b = ev.target.closest('[data-k]'); if (b) done(b.dataset.k === 'ok' ? val() : (o.input ? null : false)); });
      m.addEventListener('keydown', ev => { if (ev.key === 'Escape'){ ev.stopPropagation(); done(o.input ? null : false); } else if (ev.key === 'Enter' && o.input){ ev.preventDefault(); done(val()); } });
      document.body.appendChild(m);
      const i = m.querySelector('.sc-in'); if (i){ i.focus(); i.select(); } else { const b = m.querySelector('[data-k=ok]'); if (b) b.focus(); }
    });
  }
  const notice = (text, title) => ask({title:title || L('No se ha podido completar', 'Could not be completed'), text:esc(text), ok:L('Entendido', 'OK'), info:true});
  // nombre de un archivo nuevo: vacío = «Sin nombre»
  async function askName(title, value, ok){
    const n = await ask({title, text:L('Escribe un nombre para el archivo. Se guarda en la nube y puedes cambiarlo cuando quieras.', 'Type a name for the file. It is saved in the cloud and you can change it whenever you like.'),
      input:true, value:value || '', placeholder:L('Por ejemplo: Programa Hospital 2026', 'For example: Hospital Programme 2026'), ok:ok || L('Crear', 'Create')});
    return n == null ? null : (n || L('Sin nombre', 'Untitled'));
  }
  const when = t => t ? new Date(t).toLocaleString(C.loc ? C.loc() : undefined, {day:'2-digit', month:'2-digit', year:'numeric', hour:'2-digit', minute:'2-digit'}) : '';
  const who = e => !e ? '' : e === email ? L('tú', 'you') : e;
  const ROLE = r => ({owner:L('Propietario', 'Owner'), editor:L('Editor', 'Editor'), viewer:L('Lector', 'Viewer')})[r] || '';
  const msg = e => { const s = (e && e.message) || String(e); return /NO_ACCESS/.test(s) ? L('No tienes acceso a este archivo.', 'You do not have access to this file.') : /NOT_FOUND/.test(s) ? L('El archivo no existe o se ha eliminado.', 'The file does not exist or was deleted.') : /NO_USER/.test(s) ? L('El almacén no puede saber quién eres: entra con tu cuenta de la organización.', 'The store cannot tell who you are: sign in with your organisation account.') : s; };

  /* ---------- estado ---------- */
  const canEdit = () => !!doc && (doc.role === 'owner' || doc.role === 'editor');
  function state(){ if (C && C.onState) try{ C.onState(); }catch(e){} }
  function setDoc(d){ doc = d; try{ localStorage.setItem('suitecloud-last-' + C.app, d ? d.id : ''); }catch(e){} try{ document.documentElement.classList.toggle('sc-ro', roOn()); }catch(e){} startPing(); state(); }

  /* ---------- solo lectura (archivos compartidos como lector) ----------
     No se puede escribir en los campos de datos (se ponen de solo lectura al entrar en ellos); los buscadores, filtros,
     desplegables, pestañas y exportaciones siguen funcionando. Si algo llega a cambiar los datos (botones Añadir, Importar,
     Eliminar…), se deshace al momento volviendo a lo que había y se avisa. */
  let roBase = null, roWarn = false, roBusy = false;
  const roOn = () => !!doc && doc.role === 'viewer';
  const roOk = el => !!el.closest('.sc-back, .ui-dlg, [data-ro-ok]') || el.type === 'search'
    || /buscar|busca|search|filtr|find/i.test([el.placeholder, el.id, el.name, el.className, el.getAttribute('aria-label'), el.title].join(' '));
  const roText = el => el && ((el.tagName === 'INPUT' && !/^(checkbox|radio|button|submit|reset|file|range|color|hidden|image)$/i.test(el.type)) || el.tagName === 'TEXTAREA');
  document.addEventListener('focusin', ev => { const el = ev.target;
    if (roText(el)){ if (roOn() && !roOk(el)){ if (!el.readOnly){ el.readOnly = true; el.dataset.scro = '1'; } } else if (el.dataset.scro){ el.readOnly = false; delete el.dataset.scro; } } }, true);
  document.addEventListener('beforeinput', ev => { if (roOn() && ev.target && ev.target.isContentEditable && !roOk(ev.target)) ev.preventDefault(); }, true);
  function roRevert(){
    if (roBusy || roBase == null) return;
    setTimeout(async () => {
      if (!roOn() || roBusy) return;
      let cur = null; try{ cur = C.getContent(); }catch(e){}
      if (cur === roBase) return;   // solo ha cambiado la vista (pestaña, filtro…), no los datos
      roBusy = true;
      try{ await C.apply(roBase, doc); }catch(e){}
      try{ roBase = C.getContent(); }catch(e){}
      roBusy = false;
      if (!roWarn){ roWarn = true; C.toast && C.toast(L('Solo lectura: este archivo no se puede cambiar. Puedes filtrar, mirar y exportar; para trabajar con él, haz una copia.', 'Read-only: this file cannot be changed. You can filter, look and export; to work on it, make a copy.')); }
    }, 0);
  }
  function statusText(){
    if (!doc) return '';
    let t = doc.role === 'viewer' ? L('Solo lectura', 'Read-only') : saving ? L('Guardando…', 'Saving…') : err ? L('No se ha podido guardar', 'Could not save') : timer ? L('Cambios pendientes…', 'Pending changes…') : lastSaved ? `${L('Guardado en la nube', 'Saved to the cloud')} · ${lastSaved.toLocaleTimeString(C.loc ? C.loc() : undefined, {hour:'2-digit', minute:'2-digit'})}` : L('En la nube', 'In the cloud');
    if (others.length) t += ' · ' + (others.length === 1 ? L(`${others[0]} también lo está editando`, `${others[0]} is also editing`) : L(`${others.length} personas más lo están editando`, `${others.length} more people are editing`));
    return t;
  }

  /* ---------- guardado automático ---------- */
  function changed(){
    if (roOn()) return roRevert();
    if (!doc || !canEdit()) return;
    pendingContent = C.getContent();   // lo de este archivo, aunque luego la app cargue otro antes de guardarse
    clearTimeout(timer); timer = setTimeout(() => { timer = null; flush(); }, 2500); state();
  }
  async function flush(force){
    if (!doc || !canEdit()) return;
    clearTimeout(timer); timer = null;
    if (saving){ again = true; return; }
    saving = true; err = ''; state();
    try{
      const content = pendingContent != null ? pendingContent : C.getContent(); pendingContent = null;
      const r = await call('save', doc.id, content, doc.rev, (C.getName() || '').trim() || doc.name, session, !!force);
      if (r.conflict){ saving = false; state(); return conflict(r.doc); }
      doc = r.doc; lastSaved = new Date(); if (C.saved) C.saved();
    }catch(e){ err = msg(e); }
    saving = false; state();
    if (again){ again = false; flush(); }
  }
  function conflict(d){
    const m = modal(`<div class="sc-head"><h2>${L('Otra persona ha guardado cambios', 'Someone else saved changes')}</h2></div>
      <p>${L(`<b>${esc(who(d.updatedBy))}</b> guardó «${esc(d.name)}» el ${esc(when(d.updated))}, mientras tú también lo editabas.`, `<b>${esc(who(d.updatedBy))}</b> saved “${esc(d.name)}” on ${esc(when(d.updated))} while you were also editing it.`)}</p>
      <div class="sc-foot"><button class="pri" data-c="load">${L('Cargar su versión', 'Load their version')}</button><button data-c="mine">${L('Sobrescribir con la mía', 'Overwrite with mine')}</button><button data-c="copy">${L('Guardar la mía como copia', 'Save mine as a copy')}</button></div>`, 'sm');
    m.addEventListener('click', async ev => { const b = ev.target.closest('[data-c]'); if (!b) return; close();
      if (b.dataset.c === 'load') openDoc(d.id, true); else if (b.dataset.c === 'mine') flush(true); else copy(); });
  }
  function startPing(){
    clearInterval(pingT); others = [];
    if (!doc) return;
    const tick = async () => { if (!doc) return; try{ const r = await call('ping', doc.id, session); others = (r.others || []).filter(e => e !== email);
      // lectores: si alguien ha guardado cambios, se cargan solos (los editores lo ven al guardar: aviso de conflicto)
      if (r.rev && r.rev !== doc.rev && doc.role === 'viewer') await openDoc(doc.id, true);
      state(); }catch(e){} };
    tick(); pingT = setInterval(tick, 45000);
  }

  /* ---------- abrir / crear ---------- */
  // deja de trabajar con el archivo actual: lo que faltaba por guardar se envía antes
  function detach(){
    if (doc && timer && canEdit()){ const d = doc, c = pendingContent != null ? pendingContent : C.getContent(); clearTimeout(timer); timer = null; pendingContent = null;
      call('save', d.id, c, d.rev, d.name, session).catch(() => {}); }
    setDoc(null);
  }
  async function openDoc(id, quiet, silent){
    if (doc && doc.id !== id) detach();
    try{
      const r = await call('open', id);
      if ((await C.apply(r.content, r.doc)) === false) return false;
      lastSaved = null; err = ''; setDoc(r.doc); close();
      roBase = null; roWarn = false; if (r.doc.role === 'viewer'){ try{ roBase = C.getContent(); }catch(e){} }
      if (!quiet && r.doc.role === 'viewer') C.toast && C.toast(L('Abierto en solo lectura: puedes mirar, filtrar y exportar, pero no cambiar datos (para trabajar con él, «Hacer una copia»)', 'Opened read-only: you can look, filter and export, but not change data (to work on it, “Make a copy”)'));
      return true;
    }catch(e){ if (silent){ try{ localStorage.removeItem('suitecloud-last-' + C.app); }catch(x){} } else notice(msg(e)); return false; }
  }
  // crea un archivo en la nube con lo que la app tiene ahora (nuevo, importado de un .json o copia)
  // espera a que no quede nada por guardar
  async function settle(){ for (let i = 0; i < 200 && (timer || saving || again); i++){ if (timer && !saving) await flush(); else await new Promise(r => setTimeout(r, 150)); } }
  // cerrar el archivo: termina de guardarlo, deja la app en blanco y vuelve a enseñar los archivos
  async function closeDoc(){
    if (!doc) return openDialog(true);
    await settle();
    if (err && !(await ask({title:L('Cambios sin guardar', 'Unsaved changes'), text:esc(L('No se han podido guardar los últimos cambios: ', 'The latest changes could not be saved: ') + err) + '<br><br>' + L('Si cierras el archivo ahora, se perderán.', 'If you close the file now, they will be lost.'), ok:L('Cerrar igualmente', 'Close anyway'), danger:true}))) return;
    clearInterval(pingT); setDoc(null); lastSaved = null; err = '';
    if (C.blank) C.blank();
    openDialog(true);
  }
  async function createFromCurrent(name){
    if (doc) detach();   // lo pendiente del archivo anterior va a ese archivo, no al nuevo
    try{ const d = await call('create', C.app, (name || C.getName() || '').trim() || L('Sin nombre', 'Untitled'), C.getContent());
      lastSaved = new Date(); err = ''; setDoc(d); if (C.saved) C.saved(); close(); C.toast && C.toast(L(`Guardado en la nube: «${d.name}»`, `Saved to the cloud: “${d.name}”`)); return d; }
    catch(e){ notice(msg(e)); return null; }
  }
  async function copy(){
    const n = await askName(L('Hacer una copia', 'Make a copy'), ((C.getName() || (doc && doc.name) || '') + ' ' + L('(copia)', '(copy)')).trim(), L('Crear la copia', 'Create the copy')); if (n == null) return;
    if (C.setName) C.setName(n);
    return createFromCurrent(n);
  }

  // diálogo «Abrir»
  let tab = 'mine', q = '', listCache = null;
  async function openDialog(first){
    const head = `<div class="sc-head"><h2>${L('Abrir', 'Open')} · ${esc(C.appName())}</h2><span class="sp"></span><button class="ghost" data-o="close">${first ? L('Seguir sin archivo', 'Continue without a file') : L('Cerrar', 'Close')}</button></div>`;
    const m = modal(head + `<div class="sc-empty">${connecting || starting ? L('Conectando con la nube…', 'Connecting to the cloud…') : L('Cargando…', 'Loading…')}</div>`);
    const paint = () => {
      const all = (listCache && listCache.docs) || [], mine = all.filter(d => d.role === 'owner'), shared = all.filter(d => d.role !== 'owner');
      const rows = (tab === 'mine' ? mine : shared).filter(d => !q || d.name.toLowerCase().includes(q.toLowerCase()) || d.owner.includes(q.toLowerCase()));
      const last = (() => { try{ return localStorage.getItem('suitecloud-last-' + C.app); }catch(e){ return ''; } })();
      const day = t => t ? new Date(t).toLocaleDateString(C.loc ? C.loc() : undefined, {day:'2-digit', month:'2-digit', year:'numeric'}) : '';
      const card = d => `<div class="sc-card${doc && doc.id === d.id ? ' cur' : ''}" data-o="open" data-id="${esc(d.id)}" title="${esc(d.name)}&#10;${esc(L('Modificado', 'Modified'))}: ${esc(when(d.updated))} · ${esc(who(d.updatedBy))}${tab === 'shared' ? '&#10;' + esc(L('Propietario', 'Owner')) + ': ' + esc(d.owner) : ''}">
          <button class="sc-del" data-o="del" data-id="${esc(d.id)}" title="${d.role === 'owner' ? L('Eliminar el archivo', 'Delete the file') : L('Quitar de mi lista', 'Remove from my list')}" aria-label="${d.role === 'owner' ? L('Eliminar', 'Delete') : L('Quitar', 'Remove')}">✕</button>
          <span class="sc-ico">${ICO_DOC}${d.editors.length + d.viewers.length || tab === 'shared' ? `<span class="sc-sh" title="${L('Compartido', 'Shared')}">${ICO_PPL}</span>` : ''}</span>
          <span class="sc-cn">${esc(d.name)}</span><span class="sc-cd">${esc(day(d.updated))}</span>
          ${tab === 'shared' ? `<span class="sc-co">${esc(d.owner.split('@')[0])} · ${ROLE(d.role)}</span>` : ''}${doc && doc.id === d.id ? `<span class="sc-badge">${L('abierto', 'open')}</span>` : ''}</div>`;
      const body = `<div class="sc-grid">${tab === 'mine' && !q ? `<div class="sc-card sc-new" data-o="new"><span class="sc-ico">+</span><span class="sc-cn">${L('Nuevo', 'New')}</span></div>` : ''}${rows.map(card).join('')}</div>`
        + (rows.length ? '' : `<div class="sc-empty">${q ? L('Ningún archivo coincide con la búsqueda.', 'No file matches the search.') : tab === 'mine' ? L('Todavía no tienes archivos en la nube: crea uno nuevo o abre un .json.', 'You have no files in the cloud yet: create a new one or open a .json.') : L('Nadie ha compartido archivos contigo todavía.', 'Nobody has shared files with you yet.')}</div>`);
      m.querySelector('.sc-box').innerHTML = head + `<div class="sc-tabs"><button data-o="tab" data-t="mine" class="${tab === 'mine' ? 'on' : ''}">${L('Mis archivos', 'My files')} <span class="sc-muted">${mine.length}</span></button><button data-o="tab" data-t="shared" class="${tab === 'shared' ? 'on' : ''}">${L('Compartidos conmigo', 'Shared with me')} <span class="sc-muted">${shared.length}</span></button></div>
        <div class="sc-row"><input type="text" id="sc-q" placeholder="${L('Buscar…', 'Search…')}" value="${esc(q)}"></div>
        <div class="sc-files">${body}</div>
        <div class="sc-foot"><button data-o="json">${L('Abrir archivo JSON…', 'Open JSON file…')}</button>${C.openDrive ? `<button data-o="drive">${L('Importar de Google Drive…', 'Import from Google Drive…')}</button>` : ''}<span class="sp"></span><span class="sc-muted sc-small">${esc(email)}</span></div>`;
      const qi = m.querySelector('#sc-q'); qi.oninput = () => { q = qi.value; const p = qi.selectionStart; paint(); const n = m.querySelector('#sc-q'); n.focus(); n.setSelectionRange(p, p); };
    };
    m.addEventListener('click', async ev => {
      const b = ev.target.closest('[data-o]'); if (!b) return; const a = b.dataset.o;
      if (a === 'close') return close();
      if (a === 'tab'){ tab = b.dataset.t; return paint(); }
      if (a === 'del'){ ev.stopPropagation(); const d = listCache.docs.find(x => x.id === b.dataset.id);
        const own = d.role === 'owner';
        if (!(await ask({title:own ? L('Eliminar el archivo', 'Delete the file') : L('Quitar de tu lista', 'Remove from your list'),
          text:own ? L(`Se eliminará «<b>${esc(d.name)}</b>» para ti y para todas las personas con las que lo compartes.`, `“<b>${esc(d.name)}</b>” will be deleted for you and for everyone you share it with.`) : L(`Dejarás de tener acceso a «<b>${esc(d.name)}</b>». Su propietario puede volver a compartirlo contigo.`, `You will lose access to “<b>${esc(d.name)}</b>”. Its owner can share it with you again.`),
          ok:own ? L('Eliminar', 'Delete') : L('Quitar', 'Remove'), danger:true}))) return;
        try{ await call('remove', d.id); if (doc && doc.id === d.id) setDoc(null); listCache = await call('list', C.app); paint(); }catch(e){ notice(msg(e)); } return; }
      if (a === 'open') return openDoc(b.dataset.id);
      if (a === 'new'){ const n = await askName(L('Nuevo archivo', 'New file')); if (n == null) return; if (C.blank && C.blank() === false) return; if (C.setName) C.setName(n); return createFromCurrent(n); }
      if (a === 'json'){ close(); return C.openJson(); }
      if (a === 'drive'){ close(); return C.openDrive(); }
    });
    try{ listCache = await call('list', C.app); email = listCache.email || email; if (!listCache.docs.some(d => d.role === 'owner') && listCache.docs.length) tab = 'shared'; paint(); }
    catch(e){ m.querySelector('.sc-box').innerHTML = head + `<div class="sc-err">${esc(msg(e))}</div>`; }
  }

  // diálogo «Compartir»
  async function shareDialog(){
    if (!doc) return notice(L('Primero guarda el archivo en la nube (botón «Guardar»).', 'First save the file to the cloud (“Save” button).'), L('Compartir', 'Share'));
    const own = doc.role === 'owner';
    const paint = m => {
      const ppl = [...doc.editors.map(e => [e, 'editor']), ...doc.viewers.map(e => [e, 'viewer'])];
      m.querySelector('.sc-box').innerHTML = `<div class="sc-head"><h2>${L('Compartir', 'Share')} «${esc(doc.name)}»</h2><span class="sp"></span><button class="ghost" data-s="close">${L('Cerrar', 'Close')}</button></div>
        ${own ? `<div class="sc-row"><input type="email" id="sc-em" placeholder="${L('Correo(s), separados por comas', 'Email(s), comma separated')}"><select id="sc-role"><option value="viewer">${L('Lector', 'Viewer')}</option><option value="editor">${L('Editor', 'Editor')}</option></select></div>
          <div class="sc-row"><label><input type="checkbox" id="sc-ntf" checked> ${L('Avisar por correo', 'Notify by email')}</label></div>
          <div class="sc-row"><textarea id="sc-msg" rows="2" style="flex:1" placeholder="${L('Mensaje (opcional)', 'Message (optional)')}"></textarea></div>
          <div class="sc-foot" style="margin-top:0"><span class="sp"></span><button class="pri" data-s="add">${L('Compartir', 'Share')}</button></div>` : `<p class="sc-muted">${L('Solo el propietario puede compartir o cambiar los permisos.', 'Only the owner can share or change permissions.')}</p>`}
        <h3 style="font-size:13px;margin:14px 0 6px">${L('Personas con acceso', 'People with access')}</h3>
        <div class="sc-list"><table><tbody><tr><td>${esc(doc.owner)}${doc.owner === email ? ` <span class="sc-muted">(${L('tú', 'you')})</span>` : ''}</td><td class="sc-muted" style="text-align:right">${ROLE('owner')}</td></tr>
        ${ppl.map(([e, r]) => `<tr><td>${esc(e)}${e === email ? ` <span class="sc-muted">(${L('tú', 'you')})</span>` : ''}</td><td style="text-align:right">${own ? `<select data-s="role" data-e="${esc(e)}"><option value="viewer"${r === 'viewer' ? ' selected' : ''}>${L('Lector', 'Viewer')}</option><option value="editor"${r === 'editor' ? ' selected' : ''}>${L('Editor', 'Editor')}</option><option value="owner">${L('Hacer propietario', 'Make owner')}</option><option value="">${L('Quitar acceso', 'Remove access')}</option></select>` : `<span class="sc-muted">${ROLE(r)}</span>`}</td></tr>`).join('')}</tbody></table></div>
        <div class="sc-err" id="sc-e" hidden></div>
        <p class="sc-muted sc-small" style="margin-top:10px">${L('Lector: lo abre y lo ve. Editor: además lo modifica. Solo tú, como propietario, compartes, cambias permisos o lo eliminas.', 'Viewer: opens and reads it. Editor: can also change it. Only the owner shares, changes permissions or deletes it.')}</p>`;
    };
    const m = modal('', 'sm'); paint(m);
    const fail = e => { const x = m.querySelector('#sc-e'); x.textContent = msg(e); x.hidden = false; };
    m.addEventListener('click', async ev => {
      const b = ev.target.closest('[data-s]'); if (!b) return;
      if (b.dataset.s === 'close') return close();
      if (b.dataset.s === 'add'){
        const em = m.querySelector('#sc-em').value.trim(), role = m.querySelector('#sc-role').value, ntf = m.querySelector('#sc-ntf').checked, tx = m.querySelector('#sc-msg').value.trim();
        if (!em) return m.querySelector('#sc-em').focus();
        b.disabled = true;
        try{ const before = new Set([...doc.editors, ...doc.viewers]); doc = await call('share', doc.id, em, role); state();
          const added = em.split(/[,;\s]+/).map(x => x.trim().toLowerCase()).filter(x => x && x !== doc.owner);
          if (ntf && C.notify){ try{ await C.notify({to:added, role, name:doc.name, id:doc.id, message:tx, from:email}); C.toast && C.toast(L('Compartido y avisado por correo', 'Shared and notified by email')); }
            catch(e){ notice(L('Se ha compartido, pero no se ha podido enviar el correo: ', 'Shared, but the email could not be sent: ') + msg(e), L('Correo no enviado', 'Email not sent')); } }
          else C.toast && C.toast(L('Compartido', 'Shared'));
          void before; paint(m); }
        catch(e){ b.disabled = false; fail(e); }
      }
    });
    m.addEventListener('change', async ev => {
      const s = ev.target.closest('[data-s=role]'); if (!s) return; const e = s.dataset.e, r = s.value;
      try{
        if (r === 'owner'){ if (!(await ask({title:L('Cambiar el propietario', 'Change the owner'), text:L(`<b>${esc(e)}</b> pasará a ser el propietario de «${esc(doc.name)}». Tú quedarás como editor y ya no podrás compartirlo ni eliminarlo.`, `<b>${esc(e)}</b> will become the owner of “${esc(doc.name)}”. You will stay as an editor and can no longer share or delete it.`), ok:L('Hacer propietario', 'Make owner')}))){ paint(m); return; } doc = await call('transfer', doc.id, e); }
        else doc = await call('share', doc.id, e, r);
        state(); paint(m);
      }catch(x){ fail(x); }
    });
  }

  // diálogo «Versiones»
  async function versionsDialog(){
    if (!doc) return notice(L('Este archivo todavía no está en la nube: guárdalo primero.', 'This file is not in the cloud yet: save it first.'), L('Versiones', 'Versions'));
    const m = modal(`<div class="sc-head"><h2>${L('Versiones', 'Versions')} · ${esc(doc.name)}</h2><span class="sp"></span><button class="ghost" data-v="close">${L('Cerrar', 'Close')}</button></div><div class="sc-empty">${L('Cargando…', 'Loading…')}</div>`, 'sm');
    m.addEventListener('click', async ev => {
      const b = ev.target.closest('[data-v]'); if (!b) return;
      if (b.dataset.v === 'close') return close();
      if (b.dataset.v === 'restore'){
        if (!(await ask({title:L('Recuperar esta versión', 'Restore this version'), text:L('El archivo volverá a como estaba en esta versión. Lo que hay ahora no se pierde: queda guardado como otra versión.', 'The file will go back to how it was in this version. The current content is not lost: it is kept as another version.'), ok:L('Recuperar', 'Restore')}))) return;
        try{ const c = await call('version', doc.id, b.dataset.id); if ((await C.apply(c, doc)) === false) return; close(); if (canEdit()) flush(true); C.toast && C.toast(L('Versión recuperada', 'Version restored')); }catch(e){ notice(msg(e)); }
      }
      if (b.dataset.v === 'dl'){ try{ const c = await call('version', doc.id, b.dataset.id); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([c], {type:'application/json'})); a.download = `${doc.name} ${b.dataset.at}.json`.replace(/[\\/:*?"<>|]+/g, '_'); a.click(); }catch(e){ notice(msg(e)); } }
    });
    try{ const V = await call('versions', doc.id);
      m.querySelector('.sc-box').innerHTML = `<div class="sc-head"><h2>${L('Versiones', 'Versions')} · ${esc(doc.name)}</h2><span class="sp"></span><button class="ghost" data-v="close">${L('Cerrar', 'Close')}</button></div>
        <p class="sc-muted sc-small" style="margin-top:0">${L('Se guardan las de los últimos 10 días: una por sesión de trabajo y, mientras se edita, como mucho una cada 30 minutos.', 'Versions from the last 10 days are kept: one per work session and, while editing, at most one every 30 minutes.')}</p>
        <div class="sc-list">${V.length ? `<table><tbody>${V.map((v, i) => `<tr><td>${esc(when(v.at))}${i === 0 ? `<span class="sc-badge">${L('actual', 'current')}</span>` : ''}<br><span class="sc-muted sc-small">${esc(who(v.by))}</span></td>
          <td style="text-align:right;white-space:nowrap">${i && canEdit() ? `<button data-v="restore" data-id="${esc(v.vid)}">${L('Recuperar', 'Restore')}</button> ` : ''}<button class="ghost" data-v="dl" data-id="${esc(v.vid)}" data-at="${esc(v.at.slice(0, 16).replace('T', ' '))}">${L('Descargar', 'Download')}</button></td></tr>`).join('')}</tbody></table>` : `<div class="sc-empty">${L('Sin versiones.', 'No versions.')}</div>`}</div>`;
    }catch(e){ m.querySelector('.sc-box').innerHTML += `<div class="sc-err">${esc(msg(e))}</div>`; }
  }

  /* ---------- arranque ---------- */
  // documento pedido en la dirección (enlace del correo): ?doc=… en la app suelta, o la suite lo pasa en __HUB
  function startDoc(){
    return new Promise(res => {
      try{ const H = parent && parent !== window && parent.__HUB; if (H && H.doc && (H.docApp ? H.docApp === C.app : (!H.app || H.app === C.app))){ const d = H.doc; H.doc = ''; H.docApp = ''; return res(d); } }catch(e){}
      try{ const m = /[?&]doc=([\w-]+)/.exec(location.search); if (m) return res(m[1]); }catch(e){}
      try{ if (window.google && google.script && google.script.url) return google.script.url.getLocation(l => res((l && l.parameter && l.parameter.doc) || '')); }catch(e){}
      res('');
    });
  }
  // C: {app, appName(), L(es,en), loc(), getContent(), getName(), setName(n), apply(text, doc) → false si no vale, blank(), saved(),
  //     onState(), toast(t), openJson(), openDrive()?, notify({to, role, name, id, message}) → Promise, storeUrl() → Promise<url>}
  async function init(cfg){
    C = cfg;
    let url = '';
    const mockQ = () => { try{ return /[?&]cloudmock\b/.test(location.search) || (parent !== window && /[?&]cloudmock\b/.test(parent.location.search)); }catch(e){ return false; } };
    // la dirección del almacén se recuerda en el navegador para empezar a conectar sin esperar al servidor (se comprueba a la vez)
    let fresh = Promise.resolve('');
    if (mockQ()) url = 'mock';
    else {
      let cached = ''; try{ cached = localStorage.getItem('suitecloud-url') || ''; }catch(e){}
      starting = !!(C.storeUrl || cached); if (starting) state();   // la barra pasa ya a «Abrir» de la nube
      fresh = (async () => { try{ return C.storeUrl ? (await C.storeUrl()) || '' : ''; }catch(e){ return null; } })();
      fresh.then(u => { try{ if (u) localStorage.setItem('suitecloud-url', u); else if (u === '') localStorage.removeItem('suitecloud-url'); }catch(e){} });
      url = cached || await fresh || '';
    }
    if (!url){ starting = false; connErr = L('sin dirección del almacén (SUITE_STORE_URL / STORE_URL vacía)', 'no store address (SUITE_STORE_URL / STORE_URL empty)'); state(); return false; }
    starting = false; connecting = true; state();
    // un enlace (correo de compartir) manda; si no, se vuelve al archivo que estaba abierto la última vez (si no se cerró);
    // si no hay ninguno, la ventana de archivos sale ya, mientras termina de conectar
    let want = await startDoc();
    let last = ''; try{ last = localStorage.getItem('suitecloud-last-' + C.app) || ''; }catch(e){}
    if (want === '__dialog__'){ want = ''; last = ''; }   // desde el menú del icono en la suite: «Otros archivos o nuevo…»
    const early = !want && !last;
    const tryUrl = async u => { await connect(u); const w = await callT(25000, 'whoami'); email = w.email; };
    const first = tryUrl(url);   // la conexión empieza antes de abrir la ventana, que espera a que termine
    first.catch(() => {});
    if (early) openDialog(true);
    try{ await first; }
    catch(e){
      const f = await fresh;   // la dirección recordada ya no vale (el almacén se volvió a implementar): se prueba la del servidor
      let ok = false;
      if (f && f !== url){ ready = null; port = null; try{ await tryUrl(f); ok = true; if (early) openDialog(true); }catch(e2){ e = e2; } }
      if (!ok){ connecting = false; starting = false; connErr = msg(e); close(); C.toast && C.toast(L('No se ha podido conectar con el almacén en la nube: se usa Google Drive', 'Could not connect to the cloud store: using Google Drive') + ' (' + connErr + ')'); ready = null; port = null; mock = false; state(); return false; }
    }
    connecting = false; connErr = ''; state();
    if (doc || userOpen) return true;   // si mientras conectaba se abrió un archivo o el usuario pulsó «Abrir», se respeta
    if (early) return true;
    if (want){ if (await openDoc(want)) return true; }
    if (last && await openDoc(last, true, true)) return true;
    openDialog(true);
    return true;
  }
  window.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && timer) flush(); });
  window.addEventListener('beforeunload', ev => { if (timer || saving){ flush(); ev.preventDefault(); ev.returnValue = ''; } });

  // para el portal de la suite: conexión sin interfaz (menú de archivos de los iconos)
  function hubConnect(url){ return connect(url); }
  return {init, ask, askName, notice, hubConnect, rpc:(fn, ...args) => call(fn, ...args), openId:id => openDoc(id), connecting:() => connecting, connError:() => connErr, active:() => !!(port || mock || connecting || starting), doc:() => doc, role:() => doc && doc.role, email:() => email, canEdit, statusText, changed, saveNow:() => flush(),
    openDialog:() => { if (connecting || starting) userOpen = true; return openDialog(false); }, shareDialog, versionsDialog, createFromCurrent, copy, pending:() => !!(timer || saving), error:() => err,
    detach, closeDoc};
})();
