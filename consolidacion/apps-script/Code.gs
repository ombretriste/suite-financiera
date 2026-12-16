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

// Configuración y comentarios IA por usuario.
function aiCfg_(){ const up=PropertiesService.getUserProperties(), raw=up.getProperty('ai_cfg'); let c={}; try{c=JSON.parse(raw||'{}')||{};}catch(e){} c.p=c.p||{}; return c; }
function aiConfig(){ const c=aiCfg_(), up=PropertiesService.getUserProperties(), sp=PropertiesService.getScriptProperties(), g=c.p.gemini||{}, d=c.p.daisei||{}, sk=sp.getProperty('GEMINI_API_KEY')||'';
  const clean=(x,n,u)=>({name:x.name||n,url:x.url||u,model:x.model||'',auth:x.auth||'bearer',via:x.via==='browser'?'browser':'server',hasOwnKey:!!x.key,hasKey:!!(x.key||((n==='Gemini')&&sk)),keyTail:(x.key||'').slice(-4)});
  const p={gemini:clean(g,'Gemini','https://generativelanguage.googleapis.com'),daisei:clean(d,'Daisei','')}; const ready=x=>!!(x.via==='browser'?x.hasOwnKey:x.hasKey); return {def:c.def==='daisei'?'daisei':'gemini',p,ready:{gemini:ready(p.gemini),daisei:!!(p.daisei.url&&ready(p.daisei))}}; }
function aiSaveConfig(cfgJson){ let n=typeof cfgJson==='string'?JSON.parse(cfgJson):cfgJson, c=aiCfg_(); c.def=n.def==='daisei'?'daisei':'gemini'; c.p=c.p||{};
  ['gemini','daisei'].forEach(k=>{const x=n.p&&n.p[k]||{}, old=c.p[k]||{}, y=Object.assign({},old,x); if(x.key==='-') delete y.key; else if(!x.key) y.key=old.key||''; y.auth=['bearer','api-key','x-api-key'].includes(y.auth)?y.auth:'bearer'; y.via=['server','browser'].includes(y.via)?y.via:'server'; if(k==='daisei'&&y.url&&!/^https:\/\//i.test(y.url)) throw new Error('La URL de Daisei debe empezar por https://'); c.p[k]=y;});
  PropertiesService.getUserProperties().setProperty('ai_cfg',JSON.stringify(c)); return aiConfig(); }
function aiBrowserKey(provider){ const c=aiCfg_(), x=c.p[provider], via=x&&x.via||'server'; if(via!=='browser') throw new Error('Este proveedor está configurado para llamarse desde el servidor'); let k=x&&x.key||''; /* la clave del proyecto (Propiedades del script) nunca sale al navegador: solo la del propio usuario */ if(!k) throw new Error('No hay clave configurada para este proveedor'); return k; }
function prompt_(data,lang){ return (lang==='en'?'You are a financial controller analyst for a construction programme with a completion percentage. Write concise, professional monthly closing comments for management: one summary paragraph followed by 4–8 bullets beginning "- ". Highlight the most relevant changes, with formatted figures and percentages, probable causes only when supported by the data, and alerts or risks. Never invent facts. Plain text only, no markdown except the requested hyphen bullets. Respond in English.':'Eres analista financiero/controller de un programa de construcción con grado de avance. Redacta comentarios de cierre mensual concisos y profesionales para la dirección: un párrafo de resumen seguido de 4–8 viñetas que empiecen por «- ». Destaca las variaciones más relevantes, con cifras formateadas y porcentajes, causas probables solo si se deducen de los datos, y alertas o riesgos. No inventes datos. Texto plano, sin markdown salvo las viñetas solicitadas. Responde en español.'); }
function aiPrompt(payload,lang){let d=typeof payload==='string'?JSON.parse(payload):payload;return {system:prompt_(d,lang),user:'Resumen JSON del cierre:\n'+JSON.stringify(d)};}
function aiTest(provider){const c=aiCfg_(),x=c.p[provider]||{};return aiComments(JSON.stringify({}), 'es', provider, true);}
function aiComments(payload, lang, provider, test) {
  const cfg=aiCfg_(), name=provider||cfg.def, x=cfg.p[name]||{}, pr=PropertiesService.getScriptProperties(), key=x.key||(name==='gemini'?pr.getProperty('GEMINI_API_KEY'):'');
  if(!key) throw new Error('Falta la clave de '+name+'. Configúrala en Configurar IA.');
  lang = lang === 'en' ? 'en' : 'es';
  let data; try { data = typeof payload === 'string' ? JSON.parse(payload) : payload; } catch (e) { throw new Error('El resumen del cierre no tiene un formato válido'); }
  if(name==='daisei'){ if(x.via==='browser') throw new Error('Daisei está configurado para llamarse desde el navegador'); const p=test?'Responde solo: OK':prompt_(data,lang), h={}; h[x.auth==='api-key'?'api-key':x.auth==='x-api-key'?'x-api-key':'Authorization']=x.auth==='api-key'||x.auth==='x-api-key'?key:'Bearer '+key;
    let rr; try{rr=UrlFetchApp.fetch(x.url,{method:'post',contentType:'application/json',headers:h,payload:JSON.stringify({model:x.model||undefined,messages:[{role:'system',content:p},{role:'user',content:test?'Prueba de conexión':'Resumen JSON del cierre:\n'+JSON.stringify(data)}],temperature:.3,max_tokens:4000}),muteHttpExceptions:true});}catch(e){let m=String(e.message||e).replaceAll(key,'[oculta]');if(/not permitted by your admin|no permitid|permission/i.test(m))m='UrlFetch está bloqueado por el administrador; usa «Desde mi navegador» en Configurar IA.';throw new Error(m);}
    const code=rr.getResponseCode(),body=rr.getContentText()||'';let o={};try{o=JSON.parse(body)}catch(e){} if(code>=300)throw new Error('Daisei devolvió '+code+': '+String(o.error&&o.error.message||body.slice(0,300)).replaceAll(key,'[oculta]')); const z=o.choices&&o.choices[0]||{};const tx=z.message&&z.message.content||z.text||o.output_text||o.text||o.response||o.content;if(!tx)throw new Error('Daisei devolvió una respuesta vacía'); return {text:tx,model:x.model||'',provider:'daisei'}; }
  if(x.via==='browser') throw new Error('Gemini está configurado para llamarse desde el navegador');
  const model = String(x.model || pr.getProperty('GEMINI_MODEL') || 'gemini-2.5-flash').replace(/^models\//, '');
  const prompt = test?'Responde solo: OK\n\nPrueba de conexión':prompt_(data,lang) + '\n\nResumen JSON del cierre:\n' + JSON.stringify(data);
  const req = m => ({method:'post', contentType:'application/json', headers:{'x-goog-api-key':key}, payload:JSON.stringify({contents:[{role:'user',parts:[{text:prompt}]}],generationConfig:{temperature:0.3,maxOutputTokens:8192,...(/^gemini-2\.5/.test(m)?{thinkingConfig:{thinkingBudget:0}}:/^gemini-[3-9]/.test(m)?{thinkingConfig:{thinkingLevel:'low'}}:{})}}), muteHttpExceptions:true});
  // prueba varios modelos: salta los que no existen (404) y los que no tienen cuota en el plan gratuito (429 con «limit: 0»)
  const API='https://generativelanguage.googleapis.com/v1beta/models/', cache=CacheService.getScriptCache(), tried={};
  const cands=[x.model||pr.getProperty('GEMINI_MODEL'), cache.get('gemini_ok_model'), 'gemini-2.5-flash', 'gemini-flash-latest', 'gemini-2.5-flash-lite', 'gemini-flash-lite-latest', 'gemini-2.0-flash', 'gemini-2.0-flash-lite'].filter(Boolean).map(m=>String(m).replace(/^models\//,''));
  const listed=()=>{ try { const mr=UrlFetchApp.fetch(API,{method:'get',headers:{'x-goog-api-key':key},muteHttpExceptions:true}); if(mr.getResponseCode()>=300) return [];
    return (JSON.parse(mr.getContentText()||'{}').models||[]).filter(x=>/flash/i.test(x.name||'')&&!/image|tts|audio|live|embed|thinking|exp/i.test(x.name||'')&&(x.supportedGenerationMethods||[]).includes('generateContent')).map(x=>String(x.name).replace(/^models\//,'')).sort((a,b)=>(/lite/.test(a)-/lite/.test(b))||b.localeCompare(a)); } catch(e){ return []; } };
  let used='', res=null, didList=false, noQuota=[];
  for (let i=0, calls=0; calls<10; i++){ if(i>=cands.length){ if(didList) break; didList=true; listed().forEach(x=>{ if(cands.indexOf(x)<0) cands.push(x); }); if(i>=cands.length) break; }
    const m=cands[i]; if(tried[m]) continue; tried[m]=1; calls++;
    const r=UrlFetchApp.fetch(API+encodeURIComponent(m)+':generateContent',req(m)), c=r.getResponseCode(), t=r.getContentText()||'';
    used=m; res=r;
    const skip = c===404 || (c===429 && /limit:\s*0\b/.test(t)) || (c===400 && /not (found|supported)/i.test(t));
    if(!skip) break;
    if(c===429) noQuota.push(m); }
  if(res && res.getResponseCode()<300) cache.put('gemini_ok_model',used,21600);
  else if(res && noQuota.length && res.getResponseCode()===429 && /limit:\s*0\b/.test(res.getContentText()||'')) throw new Error('Tu clave de Gemini no tiene cuota gratuita para ningún modelo disponible ('+noQuota.slice(0,4).join(', ')+'). Activa la facturación del proyecto en Google AI Studio o crea la clave en otro proyecto con cuota gratuita.');
  const code=res.getResponseCode(), body=res.getContentText()||''; let out;
  try { out=JSON.parse(body); } catch(e) { out={}; }
  if(code>=300){ const msg=String(out.error&&out.error.message||'').replaceAll(key,'[oculta]'); throw new Error('Gemini no pudo generar los comentarios ('+code+'): '+(msg||'error del servicio')); }
  const cand=out.candidates&&out.candidates[0], text=cand&&cand.content&&cand.content.parts&&cand.content.parts.map(p=>p.text||'').join('').trim();
  if(!text){ const why=out.promptFeedback&&out.promptFeedback.blockReason||cand&&cand.finishReason; throw new Error(why?'Gemini no pudo responder por una restricción de contenido ('+why+').':'Gemini devolvió una respuesta vacía.'); }
  let txt=text;
  if(cand.finishReason==='MAX_TOKENS'){ const k=Math.max(txt.lastIndexOf('.\n'), txt.lastIndexOf('. '), txt.endsWith('.')?txt.length-1:-1); if(k>txt.length*0.5) txt=txt.slice(0,k+1); }   // si se corta, termina en la última frase completa
  return {text:txt,model:used,provider:'gemini'};
}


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
