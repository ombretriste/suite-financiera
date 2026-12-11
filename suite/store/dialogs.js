/* ---------- ventanas de aviso propias (suite/store/dialogs.js, copiado en cada app por apply_dialogs.py) ----------
   En lugar de alert/confirm/prompt del navegador, que dentro de Google salen como «Una página insertada en
   n-…googleusercontent.com dice…» (y en local «localhost dice…»). uiAlert(texto) avisa; await uiConfirm(texto) → true/false;
   await uiPrompt(texto, valor) → texto o null. Usan los colores de la app (variables --panel, --ink, --accent…). */
function uiDlg(o){
  const lang = (document.documentElement.lang || 'es').slice(0, 2);
  const T = (es, en) => lang === 'es' ? es : (window.__suiteT ? window.__suiteT(en) : en);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
  if (!document.getElementById('ui-dlg-css')){
    const st = document.createElement('style'); st.id = 'ui-dlg-css';
    st.textContent = `.ui-dlg{position:fixed;inset:0;z-index:5000;background:rgba(0,0,0,.34);display:flex;align-items:flex-start;justify-content:center;padding:12vh 16px;overflow:auto}
.ui-dlg .box{background:var(--panel,#fff);color:var(--ink,#242424);border-radius:8px;box-shadow:0 16px 48px rgba(0,0,0,.3);width:min(480px,100%);padding:18px 20px;font:13.5px/1.5 "Segoe UI",-apple-system,BlinkMacSystemFont,Arial,sans-serif;animation:uidlg .14s ease-out}
@keyframes uidlg{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:none}}
.ui-dlg h2{margin:0 0 10px;font-size:16px;font-weight:600;display:flex;align-items:center;gap:8px}
.ui-dlg h2 i{display:inline-grid;place-items:center;width:22px;height:22px;border-radius:50%;font:700 13px/1 inherit;font-style:normal;color:#fff;background:var(--accent,#0f6cbd);flex:none}
.ui-dlg h2 i.w{background:#c27c0e}.ui-dlg h2 i.d{background:var(--neg,#c50f1f)}
.ui-dlg .tx{white-space:pre-line;word-break:break-word;margin:0 0 14px;max-height:50vh;overflow:auto}
.ui-dlg input{width:100%;box-sizing:border-box;font:inherit;color:inherit;background:var(--input,var(--panel,#fff));border:1px solid var(--line2,#d1d1d1);border-radius:4px;padding:6px 9px;margin:0 0 14px}
.ui-dlg input:focus{outline:none;border-color:var(--accent,#0f6cbd)}
.ui-dlg .ft{display:flex;justify-content:flex-end;gap:8px}
.ui-dlg button{font:inherit;cursor:pointer;border:1px solid var(--line2,#d1d1d1);background:var(--panel,#fff);color:inherit;border-radius:4px;padding:6px 14px;min-width:84px}
.ui-dlg button:hover{background:var(--hover,#f5f5f5)}
.ui-dlg button.ok{background:var(--accent,#0f6cbd);border-color:var(--accent,#0f6cbd);color:#fff}
.ui-dlg button.ok.d{background:var(--neg,#c50f1f);border-color:var(--neg,#c50f1f)}
.ui-dlg button.ok:hover{filter:brightness(1.08)}`;
    document.head.appendChild(st);
  }
  const text = String(o.text == null ? '' : o.text);
  // confirmaciones que borran o sustituyen algo: botón rojo
  const danger = o.kind === 'confirm' && /eliminar|borrar|quitar|vaciar|sustitu|sobrescrib|descartar|delete|remove|clear|replace|overwrite|discard/i.test(text);
  const title = o.title || (o.kind === 'alert' ? T('Aviso', 'Notice') : o.kind === 'prompt' ? T('Escribe', 'Enter') : T('¿Seguro?', 'Are you sure?'));
  const icon = o.kind === 'alert' ? '<i>i</i>' : danger ? '<i class="d">!</i>' : '<i class="w">?</i>';
  return new Promise(res => {
    const prev = document.activeElement;
    const m = document.createElement('div'); m.className = 'ui-dlg';
    m.innerHTML = `<div class="box" role="${o.kind === 'alert' ? 'alertdialog' : 'dialog'}" aria-modal="true"><h2>${icon}${esc(title)}</h2>
      <div class="tx">${esc(text)}</div>${o.kind === 'prompt' ? `<input type="text" value="${esc(o.value)}">` : ''}
      <div class="ft">${o.kind === 'alert' ? '' : `<button type="button" data-k="no">${esc(T('Cancelar', 'Cancel'))}</button>`}<button type="button" class="ok${danger ? ' d' : ''}" data-k="ok">${esc(o.kind === 'alert' ? T('Entendido', 'OK') : T('Aceptar', 'OK'))}</button></div></div>`;
    const done = ok => { m.remove(); try{ if (prev && prev.focus) prev.focus(); }catch(e){}
      res(o.kind === 'prompt' ? (ok ? m.querySelector('input').value : null) : o.kind === 'alert' ? undefined : !!ok); };
    m.addEventListener('click', ev => { const b = ev.target.closest('[data-k]'); if (b) done(b.dataset.k === 'ok'); });
    m.addEventListener('mousedown', ev => { if (ev.target === m && o.kind === 'alert') done(true); });
    m.addEventListener('keydown', ev => {
      if (ev.key === 'Escape'){ ev.preventDefault(); ev.stopPropagation(); done(o.kind === 'alert'); }
      else if (ev.key === 'Enter' && (o.kind !== 'confirm' || ev.target.tagName !== 'BUTTON')){ ev.preventDefault(); ev.stopPropagation(); done(true); }
    });
    document.body.appendChild(m);
    const i = m.querySelector('input'); if (i){ i.focus(); i.select(); } else m.querySelector('[data-k=ok]').focus();
  });
}
function uiAlert(text, title){ return uiDlg({kind:'alert', text, title}); }
function uiConfirm(text, title){ return uiDlg({kind:'confirm', text, title}); }
function uiPrompt(text, value, title){ return uiDlg({kind:'prompt', text, value:value == null ? '' : value, title}); }
