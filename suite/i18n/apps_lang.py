#!/usr/bin/env python3
"""Añade francés y alemán (traducción automática) a las seis apps independientes. Se ejecutó una vez (2026-11-20);
se guarda como referencia del módulo que llevan las apps. Es idempotente: si una app ya lo tiene, no la toca.

Cliente (index.html): menú de idioma ES/EN/FR/DE en el botón #bLang; en francés o alemán la app trabaja en inglés y su
función de textos (L / LG) pasa el inglés por window.__suiteT, que lo traduce con un diccionario (navegador) y pide lo
que falta a translateTexts (Code.gs, LanguageApp). Dentro de la Suite Financiera, __suiteT lo pone el portal.
Servidor (apps-script/Code.gs): translateTexts guarda las traducciones en «Traducciones fr.json» / «… de.json» de la
carpeta de la app."""
import pathlib, re

ROOT = pathlib.Path(__file__).resolve().parents[2]
APPS = {'consolidacion': ('4.23.0', '4.24.0'), 'escalacion': ('1.19.0', '1.20.0'), 'intereses': ('1.8.0', '1.9.0'),
        'calendario': ('1.5.0', '1.6.0'), 'auditoria': ('2.0.0', '2.1.0'), 'graficos': ('1.12.1', '1.13.0')}

MODULE = r'''
/* ---------- francés y alemán (traducción automática) ----------
   La app está escrita en español e inglés. En francés o alemán trabaja en inglés y cada texto pasa por __suiteT, que lo
   traduce con un diccionario guardado en el navegador; lo que aún falta se pide a Google (translateTexts en Code.gs, solo
   en la versión de Apps Script) y se guarda también en Drive. Dentro de la Suite Financiera, __suiteT lo pone el portal. */
if (['fr', 'de'].indexOf(ui.lang2) < 0) ui.lang2 = '';
if (ui.lang2) ui.lang = 'en';
const LANG_NAMES = [['es', 'Español'], ['en', 'English'], ['fr', 'Français'], ['de', 'Deutsch']];
const curLang = () => ui.lang2 || (ui.lang === 'en' ? 'en' : 'es');
const LANG_LABEL = () => curLang().toUpperCase();
const TRX = {fr:{}, de:{}};
['fr', 'de'].forEach(g => { try{ Object.assign(TRX[g], JSON.parse(localStorage.getItem(STORE_KEY + '-tr-' + g) || '{}')); }catch(e){} });
let trxQ = new Set(), trxAsked = new Set(), trxBusy = false, trxT = 0, trxWarned = false;
function trxLocal(s){
  const g = ui.lang2;
  if (!g || !s || !/[A-Za-z]{2}/.test(s)) return s;
  if (Object.prototype.hasOwnProperty.call(TRX[g], s)) return TRX[g][s];
  if (GAS && !trxAsked.has(g + '|' + s)){ trxQ.add(s); clearTimeout(trxT); trxT = setTimeout(trxFlush, 300); }
  return s;
}
async function trxFlush(){
  const g = ui.lang2;
  if (trxBusy || !g || !trxQ.size) return;
  const list = [...trxQ].slice(0, 400);
  list.forEach(x => { trxQ.delete(x); trxAsked.add(g + '|' + x); });
  trxBusy = true;
  try{
    const r = await gas('translateTexts', g, list);
    Object.assign(TRX[g], r || {});
    try{ localStorage.setItem(STORE_KEY + '-tr-' + g, JSON.stringify(TRX[g])); }catch(e){}
    render(); if (typeof applyLang === 'function') applyLang();
  }catch(e){ langNote((g === 'fr' ? 'Traduction impossible : ' : 'Übersetzung nicht möglich: ') + (e && e.message || e)); }
  trxBusy = false;
  if (trxQ.size) trxFlush();
}
if (!window.__suiteT) window.__suiteT = trxLocal;
function langNote(m){ try{ if (typeof toast === 'function') return toast(m); }catch(e){} try{ if (typeof statusMsg === 'function') return statusMsg(m); }catch(e){} alert(m); }
function setLang(k){
  ui.lang = k === 'es' ? 'es' : 'en'; ui.lang2 = k === 'fr' || k === 'de' ? k : '';
  saveUi(); render(); if (typeof applyLang === 'function') applyLang();
  if (ui.lang2 && !GAS && !trxWarned){ trxWarned = true;
    langNote(k === 'fr' ? 'Le français est traduit automatiquement dans la version Google Apps Script ; ici, l’application s’affiche en anglais.'
      : 'Deutsch wird in der Google-Apps-Script-Version automatisch übersetzt; hier wird die App auf Englisch angezeigt.'); }
}
// menú de idioma bajo el botón ES/EN/FR/DE de la barra
function langMenu(ev){
  ev.stopPropagation();
  const old = document.getElementById('langMenu'); if (old){ old.remove(); return; }
  const r = ev.currentTarget.getBoundingClientRect(), m = document.createElement('div');
  m.id = 'langMenu'; m.className = 'menu';
  m.style.cssText = `position:fixed;top:${r.bottom + 4}px;right:${Math.max(8, innerWidth - r.right)}px;left:auto;min-width:170px;z-index:1000;display:flex;flex-direction:column`;
  m.innerHTML = LANG_NAMES.map(([k, n]) => `<button type="button" data-lang="${k}"${k === curLang() ? ' style="font-weight:600"' : ''}><span style="display:inline-block;width:1.1em">${k === curLang() ? '✓' : ''}</span>${n}</button>`).join('');
  m.addEventListener('click', e => { const t = e.target.closest('[data-lang]'); if (t){ m.remove(); setLang(t.dataset.lang); } });
  document.body.appendChild(m);
  setTimeout(() => document.addEventListener('click', function off(){ m.remove(); document.removeEventListener('click', off); }), 0);
}
'''

TEXT_FN = [
    ("const L = (es,en) => EN()?en:es;", "const L = (es,en) => EN() ? (window.__suiteT ? __suiteT(en) : en) : es;"),
    ("const LG = (es, en) => EN() ? en : es;", "const LG = (es, en) => EN() ? (window.__suiteT ? __suiteT(en) : en) : es;"),
    ("const L = (es, en) => ui.lang === 'en' ? en : es;", "const L = (es, en) => ui.lang === 'en' ? (window.__suiteT ? __suiteT(en) : en) : es;"),
    ("el.textContent = EN() ? el.dataset.en : el.dataset.es;", "el.textContent = EN() ? (window.__suiteT ? __suiteT(el.dataset.en) : el.dataset.en) : el.dataset.es;"),
]
LABELS = ["$('#langLbl').textContent=EN()?'EN':'ES';", "$('#langLbl').textContent = EN() ? 'EN' : 'ES';", "$('#langLbl').textContent = ui.lang === 'en' ? 'EN' : 'ES';"]
LABEL_NEW = "$('#langLbl').textContent = LANG_LABEL();"
CLICKS = ["$('#bLang').onclick=()=>{ ui.lang=EN()?'es':'en'; saveUi(); render(); };",
          "$('#bLang').onclick = () => { ui.lang = EN() ? 'es' : 'en'; saveUi(); render(); applyLang(); };",
          "$('#bLang').onclick = () => { ui.lang = EN() ? 'es' : 'en'; saveUi(); render(); };",
          "$('#bLang').onclick = () => { ui.lang = ui.lang === 'en' ? 'es' : 'en'; saveUi(); render(); };"]
CLICK_NEW = "$('#bLang').onclick = langMenu;   // menú de idioma: español, inglés, francés y alemán"

SERVER = '''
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
    const plain = todo.filter(s => s.indexOf('\\n') < 0 && s.indexOf('<') < 0), other = todo.filter(s => plain.indexOf(s) < 0);
    for (let i = 0; i < plain.length;) {   // de varios en varios, una línea cada uno; si no vuelven las mismas líneas, uno a uno
      const part = []; let len = 0;
      while (i < plain.length && len + plain[i].length < 4000) { part.push(plain[i]); len += plain[i].length + 1; i++; }
      if (!part.length) { part.push(plain[i]); i++; }
      let out = null;
      try { out = LanguageApp.translate(part.join('\\n'), 'en', lang).split('\\n'); } catch (e) { out = null; }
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
'''


def apply(app, old_v, new_v):
    d = ROOT / app
    p = d / 'index.html'; s = p.read_text(encoding='utf-8')
    if 'function langMenu(' in s:
        print(app, 'ya tenía el módulo'); return
    sv = "function saveUi(){ try{ localStorage.setItem(STORE_KEY+'-ui', JSON.stringify(ui)); }catch(e){} }\n"
    assert s.count(sv) == 1, app + ': saveUi'
    s = s.replace(sv, sv + MODULE)
    n = 0
    for a, b in TEXT_FN:
        if a in s: s = s.replace(a, b); n += 1
    assert n or app == 'escalacion', app + ': función de textos'
    lb = [x for x in LABELS if x in s]; assert lb, app + ': etiqueta'
    for x in lb: s = s.replace(x, LABEL_NEW)
    if app == 'escalacion':
        a = "$('#langLbl').textContent = EN() ? 'EN' : 'ES'; b.title = EN() ? 'Switch to Spanish' : 'Cambiar a inglés';"
        if a in s: s = s.replace(a, "$('#langLbl').textContent = LANG_LABEL(); b.title = 'Idioma · Language';")
    ck = [x for x in CLICKS if x in s]; assert len(ck) == 1, app + ': botón'
    s = s.replace(ck[0], CLICK_NEW)
    va = "const APP_VERSION = '%s';" % old_v
    vb = "const APP_VERSION='%s';" % old_v
    if va in s: s = s.replace(va, "const APP_VERSION = '%s';" % new_v)
    elif vb in s: s = s.replace(vb, "const APP_VERSION='%s';" % new_v)
    else: raise AssertionError(app + ': versión')
    p.write_text(s, encoding='utf-8')
    g = d / 'apps-script' / 'Code.gs'; c = g.read_text(encoding='utf-8')
    if 'function translateTexts(' not in c:
        if app == 'auditoria':
            c += SERVER + 'function translateTexts(k, lang, list) { admin_(k); return translate_(lang, list); }\n'
        else:
            c += SERVER + 'function translateTexts(lang, list) { return translate_(lang, list); }\n'
        g.write_text(c, encoding='utf-8')
    print(app, old_v, '→', new_v)


for app, (a, b) in APPS.items():
    apply(app, a, b)
