/* @@kit-start */
/* ---------- Análisis (tabla dinámica) y Panel (dashboard) comunes · suite/panel/kit.js ----------
   Se copia igual en Modelo contable, Escalación de Pagos y Modelo de caja con suite/panel/apply_kit.py (entre las marcas
   @@kit-start / @@kit-end). Cada app crea su kit con makeKit(adaptador):
     L(es, en), esc, fmt(v) importes, fmtN(v, d), loc(), uid(), toast(t), alert(t), prompt(t, v), confirm(t)
     store()        objeto del modelo donde se guardan las vistas y el panel ({views, panel}); commit() lo guarda y repinta
     ui()           objeto de interfaz (no se guarda en el modelo); saveUi(), render()
     dims, meas     campos del análisis [clave, nombre, fila => valor]; sources() [{id, label}]; rows(src) filas planas
     defView()      configuración inicial del análisis
     kpis()         indicadores [{id, label, value, fmt:'money'|'pct'|'num'|'text', sub, tone:'pos'|'neg'|'', cols:[{l, v}], bar, foot}]
     tables()       cuadros propios [{id, title, sub, head:[…], rows:[{c:[…], cls:'tot'|'grp'}], align:['l','r',…]}]
     charts()       series propias [{id, title, sub, cats:[…], series:[{n, v:[…]}], kind}]
     defPanel()     tarjetas del panel por defecto [{k, ref, w, show}]
     targets(), sendTo(id, tarjeta, vista)  opcionales: pestañas a las que se puede enviar el cuadro del análisis
     name(), appName(), logo() (data:image/png), download(nombre, blob), gas (función de Apps Script o null)
     root           elemento <main> sobre el que el kit escucha clics, cambios y arrastres */
function makeKit(A){
  const K = {}, L = A.L, esc = A.esc, uid = A.uid || (() => Math.random().toString(36).slice(2, 9));
  const r2 = v => Math.round((v + Number.EPSILON) * 100) / 100;
  const natCmp = (a, b) => String(a ?? '').localeCompare(String(b ?? ''), 'es', {numeric:true, sensitivity:'base'});
  const norm = s => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
  const isMon = v => /^\d{4}-\d{2}$/.test(v);
  const monLab = v => { const d = new Date(+v.slice(0, 4), +v.slice(5, 7) - 1, 1), s = d.toLocaleString(A.loc(), {month:'short'}).replace('.', ''); return s + ' ' + v.slice(0, 4); };
  const S = () => { const s = A.store(); if (!Array.isArray(s.views)) s.views = []; if (!s.panel || typeof s.panel !== 'object') s.panel = {}; if (!Array.isArray(s.panel.items)) s.panel.items = null; if (!Array.isArray(s.calc)) s.calc = []; return s; };
  const U = () => A.ui();
  const fmtv = (v, f) => v == null || v === '' ? '—' : typeof v === 'string' ? v : f === 'pct' ? (v * 100).toLocaleString(A.loc(), {minimumFractionDigits:1, maximumFractionDigits:1}) + ' %' : f === 'num' ? A.fmtN(v, 0) : A.fmt(v);
  K.uid = uid;

  /* ======================= análisis: tabla dinámica ======================= */
  const PV_AGG = () => [['sum', L('Suma', 'Sum')], ['avg', L('Media', 'Average')], ['min', L('Mín.', 'Min.')], ['max', L('Máx.', 'Max.')], ['cnt', L('Recuento', 'Count')]];
  // «Mostrar como» de cada valor: [id, nombre, sufijo corto para la cabecera]
  const PV_SHOW = () => [['val', L('Valor', 'Value'), ''], ['pct', L('% del total general', '% of grand total'), L('% total', '% total')], ['pctRow', L('% del total de la fila', '% of row total'), L('% fila', '% row')], ['pctCol', L('% del total de la columna', '% of column total'), L('% columna', '% column')],
    ['diff', L('Diferencia con el anterior', 'Difference from previous'), L('Δ anterior', 'Δ previous')], ['diffPct', L('% de variación con el anterior', '% change from previous'), L('Δ% anterior', 'Δ% previous')], ['yoy', L('Diferencia con el año anterior', 'Difference from last year'), L('Δ año anterior', 'Δ last year')], ['yoyPct', L('% de variación con el año anterior', '% change from last year'), L('Δ% año anterior', 'Δ% last year')],
    ['run', L('Acumulado progresivo', 'Running total'), L('acumulado', 'running total')], ['rank', L('Ranking (1 = mayor)', 'Rank (1 = largest)'), L('ranking', 'rank')]];
  const ROPS = ['gt', 'lt', 'between', 'neg', 'pos'], RCOL = ['g', 'a', 'r'];
  const SHOW_PCT = ['pct', 'pctRow', 'pctCol', 'diffPct', 'yoyPct'], LOPS = ['has', 'not', 'starts', 'eq'], VOPS = ['gt', 'lt', 'between', 'top', 'bottom'], GRPS = ['m', 'q', 'y', 'ytd'], RELS = ['l3', 'l6', 'l12', 'cy'], GRANS = ['d', 'm', 'q', 'y'];
  let activeSrc = '', lastPv = null;
  let pvAiBusy = false;
  const dimsFor = src => A.sourceAware ? A.dims(src) : A.dims();
  const measFor = src => withCalc(A.sourceAware ? A.meas(src) : A.meas());
  const dimsOf = () => dimsFor(activeSrc), measOf = () => measFor(activeSrc);
  const dim = k => dimsOf().find(d => d[0] === k), mea = k => measOf().find(m => m[0] === k);
  const lab = (k, v) => { v = v == null ? '' : String(v); if (v === '') return L('(vacío)', '(empty)'); if (v.charCodeAt(0) === 3) return v.slice(v.indexOf('\u0004') + 1);
    if (isMon(v)) return monLab(v); const q = /^(\d{4})-Q([1-4])$/.exec(v); return q ? `${L('T', 'Q')}${q[2]} ${q[1]}` : v; };
  const calcOf = m => m && m[3] && typeof m[3] === 'object' && typeof m[3].calc === 'function' ? m[3].calc : null;
  const showOf = v => PV_SHOW().find(s => s[0] === (v.show || 'val')) || PV_SHOW()[0];
  const valName = v => { const m = mea(v.m), s = showOf(v)[2]; return `${calcOf(m) ? '' : `${(PV_AGG().find(a => a[0] === v.agg) || [0, L('Suma', 'Sum')])[1]} ${L('de', 'of')} `}${(m || [0, ''])[1]}${s ? ` (${s})` : ''}`; };
  const mfmt = m => { const x = m && m[3]; return x === 'f4' ? 'f4' : x === 'pct' || x && x.fmt === 'pct' ? 'pct' : x && x.fmt === 'num' ? 'num' : ''; };

  /* ---- periodos: valores AAAA-MM(-DD), AAAA-Qn, Tn AAAA, AAAA ---- */
  const MRE = /^(\d{4})-(\d{2})(?:-\d{2})?/;
  const pgran = v => { v = String(v ?? ''); return /^\d{4}-\d{2}-\d{2}/.test(v) ? 'd' : /^\d{4}-\d{2}$/.test(v) ? 'm' : /^\d{4}-Q[1-4]$/.test(v) || /^[TQ][1-4] \d{4}$/.test(v) ? 'q' : /^(19|20)\d{2}$/.test(v) || v === '2100' ? 'y' : null; };
  const pparse = v => { v = String(v ?? ''); let m; if ((m = /^(\d{4})-(\d{2})(?:-(\d{2}))?/.exec(v))) return {y:+m[1], i:+m[2], d:+(m[3] || 0)}; if ((m = /^(\d{4})-Q([1-4])$/.exec(v))) return {y:+m[1], i:+m[2], d:0};
    if ((m = /^[TQ]([1-4]) (\d{4})$/.exec(v))) return {y:+m[2], i:+m[1], d:0}; if ((m = /^(\d{4})$/.exec(v))) return {y:+m[1], i:0, d:0}; return null; };
  const pyoy = v => { v = String(v ?? ''); let m; if (!pparse(v)) return null; if ((m = /^([TQ][1-4]) (\d{4})$/.exec(v))) return `${m[1]} ${+m[2] - 1}`; m = /^(\d{4})(.*)$/.exec(v); return m ? (+m[1] - 1) + m[2] : null; };
  const pcmp = (a, b) => { const x = pparse(a), y = pparse(b); if (x && y) return x.y - y.y || x.i - y.i || x.d - y.d; if (x) return -1; if (y) return 1; return natCmp(a, b); };
  const addM = (ym, n) => { let y = +ym.slice(0, 4), m = +ym.slice(5, 7) + n; while (m < 1){ m += 12; y--; } while (m > 12){ m -= 12; y++; } return `${y}-${String(m).padStart(2, '0')}`; };
  const dmeta = d => (d && d.slice(3).find(x => x && typeof x === 'object' && !Array.isArray(x))) || {};
  const granC = new Map();
  // granularidad de periodo de un campo ('d','m','q','y' o null): la marca la app ({type:'period', gran}) o se deduce de los valores
  function dgran(k, src = activeSrc){ const ck = src + '\u0001' + k; if (granC.has(ck)) return granC.get(ck); const d = dimsFor(src).find(x => x[0] === k); let g = null;
    if (d){ const meta = dmeta(d); if (meta.type === 'period' && GRANS.includes(meta.gran)) g = meta.gran;
      else { const rows = rowsOf(src), st = Math.max(1, Math.floor(rows.length / 400)), gs = new Set(); let n = 0, bad = false;
        for (let i = 0; i < rows.length; i += st){ const v = d[2](rows[i]); if (v === '' || v == null) continue; const x = pgran(v); if (!x){ bad = true; break; } gs.add(x); n++; }
        if (!bad && n) g = gs.size === 1 ? [...gs][0] : gs.size === 2 && gs.has('d') && gs.has('m') ? 'm' : null;
        if (!g && !n && meta.type === 'period') g = 'm'; } }
    granC.set(ck, g); return g; }
  const monthly = k => ['m', 'd'].includes(dgran(k));
  const cmp = k => { const d = dim(k); if (!d) return natCmp; if (dgran(k)) return pcmp; return typeof d[3] === 'function' ? d[3] : natCmp; };
  // claves de un campo según la configuración (agrupación de periodos por mes / trimestre / año)
  function kfOf(P){ const M = new Map(); return k => { let f = M.get(k); if (f) return f; const d = dim(k);
      if (!d) f = () => ''; else { const g0 = d[2], pr = P.per && P.per[k], grp = pr && pr.grp && monthly(k) ? pr.grp : '', s = o => { const v = g0(o); return v == null ? '' : String(v); };
        f = !grp ? s : grp === 'q' ? o => { const v = s(o), m = MRE.exec(v); return m ? `${m[1]}-Q${Math.floor((+m[2] - 1) / 3) + 1}` : v; } : grp === 'y' ? o => { const v = s(o), m = MRE.exec(v); return m ? m[1] : v; } : o => { const v = s(o); return MRE.test(v) ? v.slice(0, 7) : v; }; }
      M.set(k, f); return f; }; }
  // rango de meses de un campo (desde–hasta o últimos N meses / año en curso respecto al último mes con datos)
  function rangeOf(P, k, all){ const pr = P.per && P.per[k]; if (!pr || !(pr.from || pr.to || pr.rel) || !monthly(k)) return null; const g0 = dim(k)[2], mon = o => { const v = String(g0(o) ?? ''); return MRE.test(v) ? v.slice(0, 7) : ''; };
    let from = pr.from || '', to = pr.to || '';
    if (pr.rel){ let mx = ''; for (let i = 0; i < all.length; i++){ const m = mon(all[i]); if (m > mx) mx = m; } if (!mx) return null; to = mx; from = pr.rel === 'cy' ? mx.slice(0, 4) + '-01' : addM(mx, 1 - +pr.rel.slice(1)); }
    if (from && to && from > to) [from, to] = [to, from];
    return {mon, from, to, ok:m => m !== '' && (!from || m.slice(0, 7) >= from) && (!to || m.slice(0, 7) <= to)}; }

  /* ---- campos calculados del modelo (S().calc = [{id, name, f, fmt}]) ---- */
  const cfMemo = new Map();
  function cfTok(src){ const out = [], s = String(src || ''); let i = 0;
    while (i < s.length){ const c = s[i]; if (/\s/.test(c)){ i++; continue; }
      let m = /^\d+(?:[.,]\d+)?/.exec(s.slice(i)); if (m){ out.push({t:'n', v:parseFloat(m[0].replace(',', '.'))}); i += m[0].length; continue; }
      if (c === '['){ const j = s.indexOf(']', i); if (j < 0) throw new Error(L('Falta cerrar un corchete «]».', 'A bracket “]” is not closed.')); out.push({t:'r', k:s.slice(i + 1, j).trim(), br:true}); i = j + 1; continue; }
      m = /^[A-Za-z_][\w]*/.exec(s.slice(i)); if (m){ out.push({t:'r', k:m[0]}); i += m[0].length; continue; }
      if ('+-*/×÷()'.includes(c)){ out.push({t:'o', v:c === '×' ? '*' : c === '÷' ? '/' : c}); i++; continue; }
      throw new Error(L(`Carácter no válido: «${c}»`, `Invalid character: “${c}”`)); }
    return out; }
  function cfParse(src){ if (cfMemo.has(src)) return cfMemo.get(src); let r;
    try { const T = cfTok(src); let p = 0; const refs = new Set(), peek = () => T[p], eat = v => { const t = T[p]; if (t && t.t === 'o' && t.v === v){ p++; return true; } return false; };
      const fac = () => { if (eat('-')) return {t:'u', a:fac()}; if (eat('+')) return fac(); if (eat('(')){ const e = exp(); if (!eat(')')) throw new Error(L('Falta cerrar un paréntesis.', 'A parenthesis is not closed.')); return e; }
        const t = T[p++]; if (!t) throw new Error(L('La fórmula está incompleta.', 'The formula is incomplete.')); if (t.t === 'n') return {t:'n', v:t.v}; if (t.t === 'r'){ refs.add(t.k); return {t:'r', k:t.k}; } throw new Error(L(`No esperaba «${t.v}».`, `Unexpected “${t.v}”.`)); };
      const term = () => { let a = fac(); for (;;){ const t = peek(); if (t && t.t === 'o' && (t.v === '*' || t.v === '/')){ p++; a = {t:'b', op:t.v, a, b:fac()}; } else return a; } };
      const exp = () => { let a = term(); for (;;){ const t = peek(); if (t && t.t === 'o' && (t.v === '+' || t.v === '-')){ p++; a = {t:'b', op:t.v, a, b:term()}; } else return a; } };
      if (!T.length) throw new Error(L('Escribe una fórmula.', 'Enter a formula.'));
      const node = exp(); if (p < T.length) throw new Error(L('Sobra algo al final de la fórmula.', 'There is something extra at the end of the formula.'));
      r = {ok:true, node, refs:[...refs]}; } catch(e){ r = {ok:false, err:e.message || String(e), refs:[]}; }
    cfMemo.set(src, r); return r; }
  // se evalúa sobre los agregados (sumas) de las medidas; división por cero o sin datos → vacío
  function cfEval(n, s){ if (n.t === 'n') return n.v; if (n.t === 'r') return s(n.k); if (n.t === 'u'){ const a = cfEval(n.a, s); return a == null ? null : -a; }
    const a = cfEval(n.a, s), b = cfEval(n.b, s);
    if (n.op === '+' || n.op === '-') return a == null && b == null ? null : n.op === '+' ? (a || 0) + (b || 0) : (a || 0) - (b || 0);
    if (a == null || b == null) return null; if (n.op === '*') return a * b; return b === 0 ? null : a / b; }
  const cfList = () => { try { const s = A.store(); return Array.isArray(s && s.calc) ? s.calc : []; } catch(e){ return []; } };
  // añade a las medidas de la app los campos calculados que se pueden resolver con ellas (y con otros calculados anteriores)
  function withCalc(base){ const cf = cfList(); if (!cf.length) return base; const out = base.slice(), ids = new Set(base.map(m => m[0])); let pend = cf.filter(c => c && c.id && !ids.has(c.id)), more = true;
    while (more){ more = false; pend = pend.filter(c => { const p = cfParse(c.f); if (!p.ok) return false; if (!p.refs.every(r => ids.has(r))) return true;
      out.push([c.id, c.name || c.id, () => null, {calc:s => cfEval(p.node, s), fmt:c.fmt === 'pct' ? 'pct' : c.fmt === 'num' ? 'num' : undefined, kc:true, deps:p.refs}]); ids.add(c.id); more = true; return false; }); }
    return out; }

  /* ---- motor de agregación: acumuladores por celda (suma, recuento, mín., máx.) ---- */
  const accV = (x, ag) => { if (!x) return null; if (ag === 'cnt') return x.n; if (!x.c) return null; return ag === 'avg' ? x.s / x.c : ag === 'min' ? x.mn : ag === 'max' ? x.mx : x.s; };
  function mctx(ids){
    const MM = new Map(measOf().map(m => [m[0], m])), base = [], bi = new Map(), bids = [];
    const deps = m => { if (Array.isArray(m[3].deps)) return m[3].deps; const s = new Set(); try { m[3].calc(k => { s.add(k); return 1; }); } catch(e){} return [...s]; };
    const need = (k, d) => { const m = MM.get(k); if (!m || d > 8) return; if (!calcOf(m)){ if (!bi.has(k)){ bi.set(k, base.length); base.push(m[2]); bids.push(k); } return; } deps(m).forEach(x => need(x, d + 1)); };
    ids.forEach(k => need(k, 0));
    const nb = base.length;
    const ev = (k, ag, a, d = 0) => { const i = bi.get(k); if (i != null) return accV(a[i], ag); const c = calcOf(MM.get(k)); if (!c || d > 8) return null; let r;
      try { r = c(x => ev(x, 'sum', a, d + 1)); } catch(e){ r = null; } return typeof r === 'number' && isFinite(r) ? r : null; };
    return {MM, ev, bids, row:o => { const r = new Array(nb); for (let i = 0; i < nb; i++) r[i] = base[i](o); return r; },
      make:() => { const a = new Array(nb); for (let i = 0; i < nb; i++) a[i] = {s:0, c:0, n:0, mn:Infinity, mx:-Infinity}; return a; },
      add:(a, r) => { for (let i = 0; i < nb; i++){ const x = a[i]; x.n++; let v = r[i]; if (v == null || v === '' || typeof v === 'boolean') continue; v = +v; if (isNaN(v)) continue; x.s += v; x.c++; if (v < x.mn) x.mn = v; if (v > x.mx) x.mx = v; } }};
  }
  const numIn = s => { s = String(s ?? '').trim().replace(/\s/g, ''); if (!s) return null; if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.'); const x = +s; return isNaN(x) ? null : x; };

  function pvNorm(P){
    P = Object.assign({src:'', rows:[], cols:[], vals:[], fz:[], fsel:{}, flt:{}, per:{}, cmp:null, show:'val', heat:true, sub:true, q:'', sort:null, top:0, rest:false, fold:null, rules:[]}, A.defView(), P || {});
    if (P.src && !A.sources().some(s => s.id === P.src)) P.src = '';
    activeSrc = P.src;
    ['rows', 'cols', 'fz'].forEach(z => P[z] = (P[z] || []).filter(dim)); if (!P.fsel || typeof P.fsel !== 'object') P.fsel = {};
    // «% del total» general de versiones anteriores → «Mostrar como» de cada valor
    const SH = PV_SHOW().map(s => s[0]), gPct = P.show === 'pct';
    P.vals = (P.vals || []).filter(v => v && mea(v.m)).map(v => { const o = {m:v.m, agg:PV_AGG().some(a => a[0] === v.agg) ? v.agg : 'sum'}, s = v.show || (gPct ? 'pct' : ''); if (s && s !== 'val' && SH.includes(s)) o.show = s; return o; });
    P.show = 'val';
    const Z = new Set([...P.rows, ...P.cols, ...P.fz]), F0 = P.flt && typeof P.flt === 'object' ? P.flt : {}, flt = {};
    Object.keys(F0).forEach(k => { const F = F0[k] || {}, o = {}; if (!Z.has(k)) return;
      if (Array.isArray(F.sel) && !P.fz.includes(k)) o.sel = F.sel.map(String);
      if (F.lbl && LOPS.includes(F.lbl.op)) o.lbl = {op:F.lbl.op, txt:String(F.lbl.txt || '')};
      if (F.val && VOPS.includes(F.val.op)){ const m = mea(F.val.m) ? F.val.m : (P.vals[0] || {}).m || (measOf()[0] || [])[0]; if (m){ const v = {m, op:F.val.op};
        if (v.op === 'top' || v.op === 'bottom') v.n = Math.max(1, Math.min(1000, Math.floor(+F.val.n || 10))); else { v.a = F.val.a == null || F.val.a === '' || isNaN(+F.val.a) ? null : +F.val.a; if (v.op === 'between') v.b = F.val.b == null || F.val.b === '' || isNaN(+F.val.b) ? null : +F.val.b; }
        o.val = v; } }
      if (Object.keys(o).length) flt[k] = o; });
    P.flt = flt;
    const P0 = P.per && typeof P.per === 'object' ? P.per : {}, per = {};
    Object.keys(P0).forEach(k => { const x = P0[k] || {}, o = {}; if (!Z.has(k)) return; if (GRPS.includes(x.grp)) o.grp = x.grp; if (RELS.includes(x.rel)) o.rel = x.rel; else { if (/^\d{4}-\d{2}$/.test(x.from || '')) o.from = x.from; if (/^\d{4}-\d{2}$/.test(x.to || '')) o.to = x.to; } if (Object.keys(o).length) per[k] = o; });
    P.per = per;
    P.cmp = P.cmp && typeof P.cmp === 'object' && P.cols.includes(P.cmp.k) ? {k:P.cmp.k, a:String(P.cmp.a || ''), b:String(P.cmp.b || '')} : null;
    if (P.sort && (!['label', 'val'].includes(P.sort.by) || P.sort.by === 'val' && (!Number.isInteger(P.sort.i) || P.sort.i < 0 || P.sort.i >= P.vals.length) || !['asc', 'desc'].includes(P.sort.dir))) P.sort = null;
    else if (P.sort) P.sort = {by:P.sort.by, i:P.sort.by === 'val' ? P.sort.i : 0, dir:P.sort.dir};
    else P.sort = null;
    P.top = Math.min(1000, Math.max(0, Math.floor(Number(P.top) || 0))); P.rest = !!P.rest;
    // subtotales plegados: d = nivel desde el que se pliega todo (0 = todos), o = grupos con el estado contrario
    const fo = P.fold && typeof P.fold === 'object' ? P.fold : null, fd = fo && Number.isInteger(fo.d) && fo.d >= 0 ? fo.d : null, fx = fo && Array.isArray(fo.o) ? [...new Set(fo.o.map(String))].slice(0, 500) : [];
    P.fold = P.rows.length > 1 && (fd != null || fx.length) ? {d:fd, o:fx} : null;
    // colores por umbral: [{m (medida o '' = todas), op, a, b, c}] con a/b en las unidades que se ven (−10 = −10 %)
    P.rules = (Array.isArray(P.rules) ? P.rules : []).filter(r => r && ROPS.includes(r.op) && RCOL.includes(r.c)).slice(0, 12).map(r => { const o = {m:P.vals.some(v => v.m === r.m) ? r.m : '', op:r.op, c:r.c};
      if (o.m && r.s && P.vals.some(v => v.m === o.m && (v.show || 'val') === r.s)) o.s = r.s;   // s: «Mostrar como» del valor (si la medida está dos veces)
      if (r.op !== 'neg' && r.op !== 'pos'){ o.a = r.a == null || r.a === '' || isNaN(+r.a) ? null : +r.a; if (r.op === 'between') o.b = r.b == null || r.b === '' || isNaN(+r.b) ? null : +r.b; } return o; });
    return P;
  }
  K.pvNorm = pvNorm;
  /* ======================= ✨ Pedir a la IA: perfil → plan → (preguntas) → construcción y comprobación → aplicar ======================= */
  const pvAimock = () => String(location.search || '').includes('aimock');
  const clone = o => JSON.parse(JSON.stringify(o));
  // clave de un valor de periodo agrupado (mes / trimestre / año), igual que kfOf
  const gk = (v, grp) => { v = v == null ? '' : String(v); const m = MRE.exec(v); if (!m) return v; return grp === 'q' ? `${m[1]}-Q${Math.floor((+m[2] - 1) / 3) + 1}` : grp === 'y' ? m[1] : grp === 'm' ? v.slice(0, 7) : v; };
  // perfil compacto de los datos para la IA (≤ ~15 000 caracteres): nada de filas, solo estructura, valores frecuentes, periodos y totales
  function pvAiProfile(src0){
    const ss = A.sources(), cur = ss.find(x => x.id === src0) || ss[0] || {id:'', label:''}, keep = activeSrc;
    const full = (s, lim) => { const ds = dimsFor(s.id), ms = measFor(s.id), rr = rowsOf(s.id), n = rr.length, st = n > 60000 ? Math.ceil(n / 60000) : 1, o = {id:s.id, label:s.label, rows:n};
      if (st > 1) o.sampled = true;
      o.dims = ds.map(d => { const g = dgran(d[0], s.id), cnt = new Map(), f = d[2]; for (let i = 0; i < n; i += st){ const v = f(rr[i]), k = v == null ? '' : String(v); cnt.set(k, (cnt.get(k) || 0) + 1); }
        let keys = [...cnt.keys()]; const x = {id:d[0], label:d[1], type:g ? 'period' : 'text', n:keys.length};
        if (g){ x.period = g; const ps = keys.filter(k => pgran(k)).sort(pcmp); if (ps.length){ x.from = ps[0]; x.to = ps[ps.length - 1]; } }
        if (keys.length > lim){ keys = keys.sort((a, b) => cnt.get(b) - cnt.get(a)).slice(0, lim); x.more = x.n - lim; }
        x.values = keys.sort(g ? pcmp : typeof d[3] === 'function' ? d[3] : natCmp).map(v => v.slice(0, 50)); return x; });
      activeSrc = s.id;
      try { o.meas = ms.map(m => { const C = mctx([m[0]]), a = C.make(); for (let i = 0; i < n; i += st) C.add(a, C.row(rr[i]));
        const x = {id:m[0], label:m[1], fmt:mfmt(m) === 'f4' ? 'num4' : mfmt(m) || (m[0] === 'n' ? 'count' : 'money')}, t = C.ev(m[0], 'sum', a); if (t != null) x.total = Math.round(t * 100) / 100;
        if (calcOf(m)) x.calc = true; else if (a[0] && a[0].c){ x.min = Math.round(a[0].mn * 100) / 100; x.max = Math.round(a[0].mx * 100) / 100; } return x; }); }
      finally { activeSrc = keep; }
      return o; };
    const sig = id => JSON.stringify([dimsFor(id).map(d => d[0]), measFor(id).map(m => m[0])]), sig0 = sig(cur.id);
    let lim = 40, out;
    for (;;){
      const others = ss.filter(s => s.id !== cur.id).slice(0, 30).map(s => { const o = {id:s.id, label:s.label, rows:rowsOf(s.id).length}; if (sig(s.id) === sig0) o.sameFields = true; else { o.dims = dimsFor(s.id).map(d => d[0]); o.meas = measFor(s.id).map(m => m[0]); } return o; });
      out = {current:full(cur, lim), otherSources:others, calc:cfList().map(c => ({id:c.id, name:c.name, f:c.f, fmt:c.fmt || ''})),
        views:S().views.slice(-15).map(v => ({name:v.name, rows:(v.cfg || {}).rows, cols:(v.cfg || {}).cols, vals:((v.cfg || {}).vals || []).map(x => x.m)})),
        destinations:{panel:true, tabs:A.targets ? A.targets().map(t => ({id:t.id, name:t.name})) : [], newTab:!!A.newTarget}, charts:SHOW().map(a => a[0]).filter(x => x !== 'table'), aggs:PV_AGG().map(a => a[0]), shows:PV_SHOW().map(a => a[0])};
      if (JSON.stringify(out).length <= 15000 || lim <= 3) break; lim = lim > 20 ? 20 : lim > 10 ? 10 : lim > 5 ? 5 : 3; }
    return out;
  }
  K.pvAiProfile = pvAiProfile; K.pvAiSchema = pvAiProfile;
  function pvAiParse(text){ const s=String(text||''), a=s.indexOf('{'); if(a<0) throw new Error(L('La respuesta no contiene JSON.','The response contains no JSON.')); let q=false,e=false,n=0,b=-1;
    for(let i=a;i<s.length;i++){const c=s[i];if(q){if(e)e=false;else if(c==='\\')e=true;else if(c==='"')q=false;}else if(c==='"')q=true;else if(c==='{')n++;else if(c==='}'&&!--n){b=i+1;break;}} if(b<0)throw new Error(L('El JSON de la respuesta está incompleto.','The response JSON is incomplete.')); return JSON.parse(s.slice(a,b)); }
  K.pvAiParse = pvAiParse;
  // configuración de una pieza propuesta por la IA → configuración válida del análisis (o null); bad cuenta y explica lo que se ignora
  function pvAiCfg(o, src0, bad){
    o = o && typeof o === 'object' ? o : {}; bad = bad || {n:0, why:[]};
    const flag = w => { bad.n++; if (bad.why.length < 12) bad.why.push(w); };
    const ss = A.sources(), src = ss.some(s => s.id === o.src) ? o.src : ss.some(s => s.id === src0) ? src0 : (ss[0] || {}).id || ''; if (o.src != null && o.src !== src) flag('src ' + o.src);
    activeSrc = src;
    const ds = dimsFor(src), ms = measFor(src), dk = new Set(ds.map(d => d[0])), mk = new Set(ms.map(m => m[0])), aggs = PV_AGG().map(a => a[0]), shows = PV_SHOW().map(a => a[0]);
    const uniq = (a, max, what) => { const z = []; (Array.isArray(a) ? a : []).forEach(k => { if (typeof k !== 'string' || !dk.has(k)) return flag(what + ' ' + k); if (z.includes(k)) return; if (z.length >= max) return flag(what + ' > ' + max); z.push(k); }); return z; };
    const rows = uniq(o.rows, 4, 'rows'), cols = uniq(o.cols, 2, 'cols').filter(k => rows.includes(k) ? (flag('rows/cols ' + k), false) : true);
    const vals = []; (Array.isArray(o.vals) ? o.vals : []).forEach(v => { const m = v && (typeof v === 'string' ? v : v.m); if (!mk.has(m)) return flag('val ' + m); if (vals.some(x => x.m === m) || vals.length >= 6) return flag('val ' + m);
      const x = {m, agg:v.agg && aggs.includes(v.agg) ? v.agg : 'sum'}; if (v.agg && !aggs.includes(v.agg)) flag('agg ' + v.agg);
      if (v.show && v.show !== 'val'){ if (shows.includes(v.show)) x.show = v.show; else flag('show ' + v.show); } vals.push(x); });
    if (!vals.length) return flag(L('sin valores', 'no values')), null;
    const all = rowsOf(src), dv = new Map(), dvals = k => { if (!dv.has(k)){ const f = ds.find(d => d[0] === k)[2]; dv.set(k, new Set(all.map(r => { const v = f(r); return v == null ? '' : String(v); }))); } return dv.get(k); };
    const per = {}; if (o.per && typeof o.per === 'object') Object.keys(o.per).forEach(k => { const x = o.per[k] || {}, g = dk.has(k) ? dgran(k, src) : null; if (g !== 'm' && g !== 'd') return flag('per ' + k);
      const p = {}; if (GRPS.includes(x.grp)) p.grp = x.grp; if (RELS.includes(x.rel)) p.rel = x.rel; else { if (/^\d{4}-\d{2}$/.test(x.from || '')) p.from = x.from; if (/^\d{4}-\d{2}$/.test(x.to || '')) p.to = x.to; }
      if (!Object.keys(p).length) return flag('per ' + k); per[k] = p; });
    const selOk = (k, arr, what) => { if (!dk.has(k) || !Array.isArray(arr)) return flag(what + ' ' + k), null; const grp = per[k] && per[k].grp; if (grp === 'ytd') return flag(what + ' ytd ' + k), null;
      const set = grp ? new Set([...dvals(k)].map(v => gk(v, grp))) : dvals(k), a = [...new Set(arr.map(String))].filter(v => set.has(v)); if (a.length < arr.length) flag(what + ' ' + k + ': ' + L('valores que no existen', 'values that do not exist')); return a.length ? a : null; };
    const fz = uniq(o.fz, 6, 'fz').filter(k => !rows.includes(k) && !cols.includes(k)), fsel = {}, flt = {}, F0 = Object.assign({}, o.flt && typeof o.flt === 'object' ? o.flt : {});
    if (o.fsel && typeof o.fsel === 'object') Object.keys(o.fsel).forEach(k => { if (rows.includes(k) || cols.includes(k)){ F0[k] = Object.assign({}, F0[k], {sel:o.fsel[k]}); return; } const a = selOk(k, o.fsel[k], 'fsel'); if (!a) return; fsel[k] = a; if (!fz.includes(k)) fz.push(k); });
    Object.keys(F0).forEach(k => { const x = F0[k]; if (!x || typeof x !== 'object') return; if (!dk.has(k)) return flag('flt ' + k); if (!rows.includes(k) && !cols.includes(k) && !fz.includes(k)) fz.push(k); const f = {};
      if (x.sel != null){ const a = selOk(k, x.sel, 'flt.sel'); if (a){ if (fz.includes(k)) fsel[k] = a; else f.sel = a; } }
      if (x.lbl){ if (LOPS.includes(x.lbl.op) && String(x.lbl.txt || '').trim()) f.lbl = {op:x.lbl.op, txt:String(x.lbl.txt).slice(0, 80)}; else flag('flt.lbl ' + k); }
      if (x.val){ if (!VOPS.includes(x.val.op)) flag('flt.val ' + k); else { const v = {m:mk.has(x.val.m) ? x.val.m : vals[0].m, op:x.val.op}; if (x.val.m && !mk.has(x.val.m)) flag('flt.val.m ' + x.val.m);
        if (v.op === 'top' || v.op === 'bottom') v.n = Math.max(1, Math.min(1000, Math.floor(+x.val.n || 10))); else { v.a = x.val.a == null || x.val.a === '' || isNaN(+x.val.a) ? null : +x.val.a; if (v.op === 'between') v.b = x.val.b == null || x.val.b === '' || isNaN(+x.val.b) ? null : +x.val.b; }
        f.val = v; } }
      if (Object.keys(f).length) flt[k] = f; });
    let cmpK = null; if (o.cmp && typeof o.cmp === 'object'){ if (cols.includes(o.cmp.k) && dgran(o.cmp.k, src)) cmpK = {k:o.cmp.k, a:'', b:''}; else flag('cmp ' + o.cmp.k); }
    let sort = null; if (o.sort && typeof o.sort === 'object'){ if (['label', 'val'].includes(o.sort.by) && ['asc', 'desc'].includes(o.sort.dir)){ if (o.sort.by === 'label') sort = {by:'label', i:0, dir:o.sort.dir};
      else { const want = (Array.isArray(o.vals) ? o.vals : [])[+o.sort.i || 0], wm = want && (typeof want === 'string' ? want : want.m), i = Math.max(0, vals.findIndex(v => v.m === wm)); sort = {by:'val', i, dir:o.sort.dir}; } } else flag('sort'); }
    const rules = (Array.isArray(o.rules) ? o.rules : []).filter(r => { const okR = r && ROPS.includes(r.op) && RCOL.includes(r.c) && (!r.m || vals.some(v => v.m === r.m)); if (!okR) flag('rules'); return okR; });
    return pvNorm({src, rows, cols, vals, fz, fsel, flt, per, cmp:cmpK, show:'val', sort, top:Math.round(Math.max(0, Math.min(1000, Number(o.top) || 0))), rest:!!o.rest, rules, heat:true, sub:true, q:'', fold:null});
  }
  K.pvAiCfg = pvAiCfg;
  // campos calculados pedidos por la IA: se dan de alta de forma temporal para construir y comprobar, y de verdad al aplicar
  function pvAiCalcDefs(list, bad){
    const out = [], map = Object.create(null), s = S(), flag = w => { bad.n++; if (bad.why.length < 12) bad.why.push(w); };
    (Array.isArray(list) ? list : []).slice(0, 6).forEach(c => { if (!c || typeof c !== 'object') return; const name = String(c.name || '').trim().slice(0, 60), aid = String(c.id || name || '').trim();
      let f0 = String(c.formula || c.f || '').replace(/−/g, '-').replace(/×/g, '*').replace(/÷/g, '/').trim(); if (!name || !f0) return flag('calc');
      f0 = f0.replace(/\[([^\]]+)\]|[A-Za-z_]\w*/g, (t, b) => { const k = b != null ? b.trim() : t; return map[k] ? map[k] : t; });
      const r = cfNormalize(f0, null); if (r.err) return flag('calc ' + name + ': ' + r.err);
      const same = s.calc.find(x => x.f === r.f) || out.find(x => x.f === r.f), fmt = c.fmt === 'pct' || c.fmt === 'num' ? c.fmt : '';
      const id = same ? same.id : 'cf_' + uid(); if (!same){ const d = {id, name, f:r.f}; if (fmt) d.fmt = fmt; out.push(d); s.calc.push(d); }
      [aid, name, c.id].filter(Boolean).forEach(k => map[k] = id); });
    out.forEach(d => { const i = s.calc.indexOf(d); if (i >= 0) s.calc.splice(i, 1); });
    return {list:out, map};
  }
  function withTempCalc(list, fn){ const s = S(), added = []; (list || []).forEach(c => { if (!s.calc.some(x => x.id === c.id)){ const d = clone(c); s.calc.push(d); added.push(d); } });
    try { return fn(); } finally { added.forEach(d => { const i = s.calc.indexOf(d); if (i >= 0) s.calc.splice(i, 1); }); } }
  const remapM = (c, map) => { if (!c || typeof c !== 'object' || !map) return c; c = clone(c); const f = m => Object.prototype.hasOwnProperty.call(map, m) && typeof map[m] === 'string' ? map[m] : m;
    if (Array.isArray(c.vals)) c.vals = c.vals.map(v => typeof v === 'string' ? f(v) : v && Object.assign({}, v, {m:f(v.m)}));
    if (c.flt && typeof c.flt === 'object') Object.values(c.flt).forEach(x => { if (x && x.val && x.val.m) x.val.m = f(x.val.m); });
    if (Array.isArray(c.rules)) c.rules.forEach(r => { if (r && r.m) r.m = f(r.m); }); return c; };
  // resultado de una pieza, recortado: lo que ve la IA para comprobarla y redactar (nunca todas las filas)
  function pieceSum(c){ const X = compute(c), T = viewTable(c, X), body = T.rows.filter(r => r.cls !== 'tot'), tot = T.rows.find(r => r.cls === 'tot'), cut = a => a.slice(0, 12).map(x => String(x ?? '').slice(0, 40));
    const empty = !X.data.length || T.rows.every(r => r.c.slice(T.lead).every(x => x === ''));
    return {head:cut(T.head), rows:body.slice(0, 8).map(r => cut(r.c)), total:tot ? cut(tot.c) : null, nRows:body.length, nCols:T.head.length, dataRows:X.data.length, empty}; }
  function pieceBuild(p, map, src0, bad){
    if (!p || typeof p !== 'object') return null; const c = pvAiCfg(remapM(p.config || p.cfg || p, map), src0, bad); if (!c) return null;
    const ch = SHOW().some(x => x[0] === p.chart && x[0] !== 'table') ? p.chart : null, kind = p.kind === 'chart' || ch ? 'chart' : 'table';
    return {title:String(p.title || p.name || '').trim().slice(0, 80) || L('Vista IA', 'AI view'), purpose:String(p.purpose || p.note || '').slice(0, 240), kind, chart:kind === 'chart' ? ch || 'col' : null, cfg:c, sum:pieceSum(c)};
  }
  // piezas por petición: 4, o 3 con «Pensar más» (cada pieza alarga la comprobación)
  const aiMaxP = () => U().pvAiThink ? 3 : 4;
  function normPlan(o){ o = o && typeof o === 'object' ? o : {};
    // compatibilidad: una sola configuración (formato anterior) → una pieza
    let pieces = Array.isArray(o.pieces) ? o.pieces : (o.rows || o.vals) ? [{kind:o.chart ? 'chart' : 'table', chart:o.chart, title:o.name, purpose:o.note, config:o}] : [];
    const qs = (Array.isArray(o.questions) ? o.questions : []).map(q => typeof q === 'string' ? {q} : q).filter(q => q && String(q.q || q.question || '').trim()).slice(0, 3)
      .map(q => ({q:String(q.q || q.question).slice(0, 240), options:(Array.isArray(q.options) ? q.options : []).map(x => String(x).slice(0, 80)).filter(Boolean).slice(0, 6)}));
    return {understanding:String(o.understanding || o.note || '').slice(0, 600), questions:qs, pieces:pieces.slice(0, aiMaxP()), calc:Array.isArray(o.calc) ? o.calc : [], tab:String(o.tab || '').trim().slice(0, 40), narrative:String(o.narrative_plan || '').slice(0, 400)};
  }
  function pvAiBuild(plan, src0){ const bad = {n:0, why:[]}, cd = pvAiCalcDefs(plan.calc, bad), pieces = withTempCalc(cd.list, () => plan.pieces.map(p => pieceBuild(p, cd.map, src0, bad)).filter(Boolean)); cfg(); return {pieces, calc:cd.list, map:cd.map, bad}; }
  K.pvAiBuild = pvAiBuild; K.normPlan = normPlan;
  // correcciones de la comprobación: [{piece, config, chart, title, why}]
  function pvAiFix(B, fixes, src0){ let n = 0;
    withTempCalc(B.calc, () => (Array.isArray(fixes) ? fixes : []).slice(0, 6).forEach(fx => { const i = +(fx && fx.piece); const p = B.pieces[i]; if (!p || !fx.config) return;
      const nb = pieceBuild(Object.assign({kind:p.kind, chart:fx.chart || p.chart, title:fx.title || p.title, purpose:p.purpose}, {config:fx.config}), B.map, src0, B.bad); if (!nb) return;
      nb.fixed = String(fx.why || L('corregida por la IA', 'fixed by AI')).slice(0, 200); B.pieces[i] = nb; n++; }));
    cfg(); return n; }
  K.pvAiFix = pvAiFix;
  const pieceOut = (p, i) => ({piece:i, title:p.title, kind:p.kind, chart:p.chart, purpose:p.purpose, config:{src:p.cfg.src, rows:p.cfg.rows, cols:p.cfg.cols, vals:p.cfg.vals, fz:p.cfg.fz, fsel:p.cfg.fsel, flt:p.cfg.flt, per:p.cfg.per, cmp:p.cfg.cmp, sort:p.cfg.sort, top:p.cfg.top, rest:p.cfg.rest, rules:p.cfg.rules}, result:p.sum});
  const AI_STEPS = () => [['plan', L('Planificando', 'Planning')], ['build', L('Construyendo', 'Building')], ['check', L('Comprobando', 'Checking')], ['write', L('Redactando', 'Writing')]];
  function aiGuideSys(sys){ let notes = ''; try { notes = A.aiGuide ? String(A.aiGuide() || '') : typeof state !== 'undefined' && state && typeof state.aiGuide === 'string' ? state.aiGuide : ''; } catch(e){}
    try { if (typeof aiGuide === 'function') return aiGuide(sys, notes); } catch(e){} return notes.trim() ? sys + '\n\n' + L('Pautas del usuario (prioritarias):', 'User guidelines (take priority):') + '\n' + notes.trim() : sys; }
  function pvAiPlanPrompt(){ return L(`Eres un analista financiero experto que prepara análisis con la tabla dinámica de una app. Recibes la petición del usuario (request), el perfil de los datos (profile: fuentes, dimensiones con sus valores y periodos disponibles, medidas con formato, total y rango, campos calculados, vistas guardadas y destinos), la configuración actual y, si las hay, respuestas a tus preguntas (answers). Piensa qué necesita de verdad el usuario y diseña de 1 a ${aiMaxP()} piezas (tablas y gráficos) que lo respondan bien, cada una con un propósito distinto. Responde SOLO con un objeto JSON, sin texto alrededor:
{"understanding":"<qué has entendido, 1-2 frases>","questions":[{"q":"<pregunta>","options":["<opción>"]}],"pieces":[{"kind":"table|chart","title":"<título corto>","purpose":"<qué muestra y por qué>","chart":"col|stack|bar|line|area|pie|null","config":{…}}],"calc":[{"id":"<id nuevo>","name":"<nombre>","formula":"<fórmula>","fmt":"|num|pct"}],"tab":"<nombre corto para una pestaña nueva>","narrative_plan":"<qué contará el comentario final>"}
Reglas:
- questions: solo si la petición es ambigua de verdad y la respuesta cambia el análisis (qué periodo, qué medida, qué sociedad…); máximo 3, con opciones concretas sacadas del perfil. Si hay answers, no vuelvas a preguntar. Aunque preguntes, propón las piezas con la opción más probable.
- config: {"src":"<id fuente>","rows":["<dim>"],"cols":["<dim>"],"vals":[{"m":"<medida>","agg":"sum|avg|min|max|cnt","show":"val|pct|pctRow|pctCol|diff|diffPct|yoy|yoyPct|run|rank"}],"fz":["<dim>"],"fsel":{"<dim de fz>":["<valor exacto>"]},"flt":{"<dim de rows o cols>":{"sel":["<valor exacto>"],"lbl":{"op":"has|not|starts|eq","txt":"<texto>"},"val":{"m":"<medida>","op":"gt|lt|between|top|bottom","a":0,"b":0,"n":10}}},"per":{"<dim de periodo>":{"grp":"m|q|y|ytd","rel":"l3|l6|l12|cy","from":"AAAA-MM","to":"AAAA-MM"}},"cmp":{"k":"<dim de periodo que esté en cols>"},"sort":{"by":"label|val","i":0,"dir":"asc|desc"},"top":0,"rest":false,"rules":[{"m":"<medida o vacío = todas>","op":"gt|lt|between|neg|pos","a":0,"b":0,"c":"g|a|r"}]}. Usa solo ids y valores exactos del perfil y omite lo que no haga falta. Máximo 4 dims en rows, 2 en cols y 6 valores.
- Gráficos: la primera dim de rows da las categorías y la primera de cols (o los valores) las series. Para evolución pon el periodo en rows con line o col; para reparto, pie con 8 categorías como mucho (usa top y rest); para rankings, bar.
- per: agrupa (m mes, q trimestre, y año, ytd acumulado del año) y limita (rel l3/l6/l12 últimos meses o cy año en curso, o from/to); solo en dims con "period" m o d. Si el usuario pide meses concretos, usa from/to o flt.sel con valores exactos.
- show: pct % del total, pctRow/pctCol % de la fila/columna, diff/diffPct diferencia o % de variación con el periodo anterior (el periodo debe estar en cols o rows), yoy/yoyPct frente al mismo periodo del año anterior, run acumulado, rank ranking.
- cmp: columnas Actual | Anterior | Diferencia | % del último periodo frente al anterior.
- flt.val top/bottom deja los N elementos mayores/menores de esa dim; top + rest muestra los N primeros (según sort) y agrupa el resto.
- rules: colores por umbral sobre la cifra que se ve; los porcentajes en unidades de % (-10 = −10 %); c: g verde, a ámbar, r rojo.
- calc: solo si hacen falta (p. ej. margen = resultado / venta con fmt pct); la fórmula usa ids de medidas, + - * / y paréntesis; después úsalo en vals con el id que le des.
Ejemplos: «ventas por mes de 2025» → rows ["<mes>"], vals [{"m":"<venta>"}], per {"<mes>":{"grp":"m","from":"2025-01","to":"2025-12"}}, chart col. «variación con el mes anterior por cuenta, en rojo si cae más de un 10 %» → rows ["<cuenta>"], cols ["<mes>"], vals [{"m":"<importe>","show":"diffPct"}], per {"<mes>":{"rel":"l3"}}, rules [{"op":"lt","a":-10,"c":"r"}]. «las 10 cuentas con más gasto» → rows ["<cuenta>"], sort {"by":"val","i":0,"dir":"desc"}, top 10, rest true.
No inventes ni calcules cifras: la app calculará cada pieza y te enseñará el resultado para que lo compruebes.`,
`You are an expert financial analyst who builds analyses with an app's pivot table. You get the user's request, the data profile (sources, dimensions with values and available periods, measures with format, total and range, calculated fields, saved views and destinations), the current configuration and, if any, answers to your questions. Think about what the user really needs and design 1 to ${aiMaxP()} pieces (tables and charts) that answer it well, each with a different purpose. Reply ONLY with one JSON object, no surrounding text:
{"understanding":"<what you understood, 1-2 sentences>","questions":[{"q":"<question>","options":["<option>"]}],"pieces":[{"kind":"table|chart","title":"<short title>","purpose":"<what it shows and why>","chart":"col|stack|bar|line|area|pie|null","config":{…}}],"calc":[{"id":"<new id>","name":"<name>","formula":"<formula>","fmt":"|num|pct"}],"tab":"<short name for a new tab>","narrative_plan":"<what the final comment will say>"}
Rules:
- questions: only if the request is truly ambiguous and the answer changes the analysis; at most 3, with concrete options from the profile. If answers are given, do not ask again. Even when asking, propose the pieces with the most likely option.
- config: {"src":"<source id>","rows":["<dim>"],"cols":["<dim>"],"vals":[{"m":"<measure>","agg":"sum|avg|min|max|cnt","show":"val|pct|pctRow|pctCol|diff|diffPct|yoy|yoyPct|run|rank"}],"fz":["<dim>"],"fsel":{"<fz dim>":["<exact value>"]},"flt":{"<rows or cols dim>":{"sel":["<exact value>"],"lbl":{"op":"has|not|starts|eq","txt":"<text>"},"val":{"m":"<measure>","op":"gt|lt|between|top|bottom","a":0,"b":0,"n":10}}},"per":{"<period dim>":{"grp":"m|q|y|ytd","rel":"l3|l6|l12|cy","from":"YYYY-MM","to":"YYYY-MM"}},"cmp":{"k":"<period dim in cols>"},"sort":{"by":"label|val","i":0,"dir":"asc|desc"},"top":0,"rest":false,"rules":[{"m":"<measure or empty = all>","op":"gt|lt|between|neg|pos","a":0,"b":0,"c":"g|a|r"}]}. Use only ids and exact values from the profile; omit what is not needed. At most 4 dims in rows, 2 in cols and 6 values.
- Charts: the first rows dim gives the categories and the first cols dim (or the values) the series. For trends put the period in rows with line or col; for shares, pie with at most 8 categories (use top and rest); for rankings, bar.
- per groups (m month, q quarter, y year, ytd year to date) and limits (rel l3/l6/l12 last months or cy current year, or from/to); only dims with "period" m or d.
- show: pct % of total, pctRow/pctCol % of row/column, diff/diffPct difference or % change from the previous period (the period must be in cols or rows), yoy/yoyPct versus the same period last year, run running total, rank.
- cmp: Current | Previous | Difference | % columns for the latest period versus the previous one.
- flt.val top/bottom keeps the N largest/smallest items of that dim; top + rest shows the first N (by sort) and groups the rest.
- rules: threshold colours on the displayed figure; percentages in % units (-10 = −10 %); c: g green, a amber, r red.
- calc: only if needed (e.g. margin = profit / revenue with fmt pct); the formula uses measure ids, + - * / and parentheses; then use it in vals with the id you gave it.
Never invent or calculate figures: the app will compute each piece and show you the result so you can check it.`); }
  function pvAiCheckPrompt(){ return L(`Eres un revisor exigente de análisis financieros. Recibes la petición del usuario, lo que se entendió, el perfil de los datos y el resultado real de cada pieza ya calculada por la app (cabeceras, primeras filas, fila de total, nº de filas, si está vacía). Comprueba que cada pieza responde a la petición y tiene sentido: no vacía, periodo y medidas correctos, orden, top y agrupación adecuados, gráfico apropiado. Responde SOLO con JSON: {"fixes":[{"piece":<índice>,"config":{<configuración completa corregida, mismo formato que el plan>},"chart":"<tipo>|null","title":"<título>","why":"<motivo breve>"}],"comment":"<comentario>"}. Corrige solo lo necesario (fixes vacío si todo está bien). comment: comentario para el usuario, de 3 a 8 frases o viñetas con «- », que explique qué muestran las piezas y lo más relevante, citando cifras exactamente como aparecen en los resultados. No inventes cifras ni hagas cálculos que no estén en los resultados.`,
`You are a demanding reviewer of financial analyses. You get the user's request, what was understood, the data profile and the real result of each piece already computed by the app (headers, first rows, total row, number of rows, whether it is empty). Check that each piece answers the request and makes sense: not empty, right period and measures, suitable sort, top and grouping, appropriate chart. Reply ONLY with JSON: {"fixes":[{"piece":<index>,"config":{<full corrected configuration, same format as the plan>},"chart":"<type>|null","title":"<title>","why":"<short reason>"}],"comment":"<comment>"}. Fix only what is needed (empty fixes if all is fine). comment: a comment for the user, 3 to 8 sentences or "- " bullets, explaining what the pieces show and the key points, quoting figures exactly as they appear in the results. Never invent figures or calculate anything not in the results.`); }
  function pvAiWritePrompt(){ return L(`Redacta el comentario que acompañará a estas tablas y gráficos en un informe financiero. Recibes la petición del usuario y el resultado real de cada pieza. Responde SOLO con JSON: {"title":"<título corto>","comment":"<texto>"}. El texto: de 3 a 8 frases o viñetas con «- », claro y profesional, con las cifras exactamente como aparecen en los resultados (con su formato), destacando lo relevante (mayores importes, variaciones, concentración, tendencias). No inventes cifras ni hagas cálculos que no estén en los resultados.`,
`Write the comment that will accompany these tables and charts in a financial report. You get the user's request and the real result of each piece. Reply ONLY with JSON: {"title":"<short title>","comment":"<text>"}. The text: 3 to 8 sentences or "- " bullets, clear and professional, quoting figures exactly as they appear in the results (with their format), highlighting what matters (largest amounts, changes, concentration, trends). Never invent figures or calculate anything not in the results.`); }
  // simulación (?aimock): plan con 3 piezas (una sale vacía), una pregunta, una corrección y un comentario con las cifras reales
  function pvAiMock(kind, pl){
    if (kind === 'plan'){ const pr = pl.profile.current, ds = pr.dims, ms = pr.meas.filter(m => !m.calc);
      const cat = ds.find(d => d.type === 'text' && d.n >= 2 && d.n <= 80) || ds.find(d => d.type === 'text') || ds[0], per = ds.find(d => d.period === 'm' || d.period === 'd'), m0 = (ms.find(m => m.fmt === 'money') || ms[0] || pr.meas[0] || {}).id;
      if (!cat || !m0) return {understanding:'Sin datos suficientes (aimock).', pieces:[]};
      const last12 = pl.answers && pl.answers.some(a => /12/.test(a.a || '')), pieces = [
        {kind:'table', title:`${cat.label}${per ? ' por trimestre' : ''}`, purpose:'Reparto por ' + cat.label + (per ? ' y su evolución trimestral' : ''), config:{src:pr.id, rows:[cat.id], cols:per ? [per.id] : [], vals:[{m:m0, agg:'sum'}], per:per ? {[per.id]:Object.assign({grp:'q'}, last12 ? {rel:'l12'} : {})} : undefined, rules:[{op:'neg', c:'r'}]}},
        {kind:'chart', chart:'bar', title:`Top 5 · ${cat.label}`, purpose:'Los cinco mayores y el resto', config:{src:pr.id, rows:[cat.id], vals:[{m:m0, agg:'sum'}], sort:{by:'val', i:0, dir:'desc'}, top:5, rest:true}},
        {kind:'table', title:'Partidas destacadas', purpose:'Elementos con importe muy alto', config:{src:pr.id, rows:[cat.id], vals:[{m:m0, agg:'sum'}], flt:{[cat.id]:{val:{m:m0, op:'gt', a:1e15}}}}}];
      return {understanding:`Análisis de ${pr.meas.find(m => m.id === m0).label} por ${cat.label} (modo aimock).`, questions:pl.answers ? [] : [{q:'¿Qué periodo quieres analizar?', options:['Últimos 12 meses', 'Todo el periodo']}], pieces, tab:'Análisis IA', narrative_plan:'Resumen de los mayores importes.'}; }
    const said = ps => ps.map(p => { const r = p.result, t = r.total || r.rows[0] || []; return `- ${p.title}: ${r.nRows} ${r.nRows === 1 ? 'fila' : 'filas'}${t.length > 1 ? `; ${r.total ? 'total' : r.rows[0][0]} ${t[t.length - 1]}` : ''}${r.rows[0] && r.total ? `; primera: ${r.rows[0][0] || r.rows[0][1]} (${r.rows[0][r.rows[0].length - 1]})` : ''}.`; }).join('\n');
    if (kind === 'check'){ const fixes = pl.pieces.filter(p => p.result.empty).map(p => ({piece:p.piece, config:Object.assign({}, p.config, {flt:{}, sort:{by:'val', i:0, dir:'desc'}, top:10, rest:false}), title:'Las 10 mayores partidas', why:'Salía vacía: el filtro de importe no dejaba ninguna fila; se muestran las 10 mayores.'}));
      return {fixes, comment:`Comentario de ejemplo (aimock) con las cifras calculadas:\n${said(pl.pieces)}`}; }
    return {title:'Comentario de la IA', comment:`Comentario de ejemplo (aimock) de las piezas elegidas:\n${said(pl.pieces)}`};
  }
  let aiTok = 0;
  const AIST = () => { const u = U(); return u.pvAi || (u.pvAi = {q:'', note:''}); };
  async function aiCall(kind, system, payload, tok){
    const st = AIST(); let o;
    if (pvAimock()){ await new Promise(r => setTimeout(r, 350)); o = pvAiMock(kind, clone(payload)); }
    else { if (!A.aiAsk) throw new Error(L('La IA no está disponible en esta app.', 'AI is not available in this app.'));
      const opts = {}; if (U().pvAiThink){ opts.think = true; opts.budget = kind === 'plan' ? 8192 : 4096; }   /* comprobar/redactar con menos presupuesto: Apps Script corta a los 60 s */ if (st.prov) opts.provider = st.prov;
      const r = await A.aiAsk(aiGuideSys(system), JSON.stringify(payload), opts); if (r === null || tok !== aiTok) return null; if (r.provider) st.prov = r.provider; o = pvAiParse(r.text); }
    return tok === aiTok ? o : null;
  }
  const CANCEL = {};
  // mode: undefined = petición nueva, 'answer' = con las respuestas, 'skip' = seguir sin responder
  async function pvAiRun(mode){
    const u = U(), st = AIST(), q = String(st.q || '').trim(); if (!q || pvAiBusy) return;
    const tok = ++aiTok; pvAiBusy = true; st.note = ''; delete st.busy;
    if (!mode){ st.plan = null; st.ask = null; st.round = 0; st.build = null; st.prov = null; }
    const step = s => { if (tok !== aiTok) throw CANCEL; st.step = s; A.render(); };
    try {
      step('plan');
      const P = cfg(), src0 = P.src, profile = pvAiProfile(src0), answers = mode === 'answer' && st.ask ? st.ask.map(x => ({q:x.q, a:String(x.a || '').trim()})).filter(x => x.a) : null;
      const pl = {request:q, profile, current:{src:P.src, rows:P.rows, cols:P.cols, vals:P.vals, fz:P.fz, fsel:P.fsel, flt:P.flt, per:P.per, cmp:P.cmp, sort:P.sort, top:P.top, rest:P.rest, rules:P.rules}};
      if (answers && answers.length) pl.answers = answers; if (mode && st.plan) pl.previous = {understanding:st.plan.understanding, questions:st.plan.questions};
      let plan; if (mode === 'skip' && st.pending) plan = st.pending;   // «Seguir sin responder»: el plan propuesto ya trae piezas con la opción más probable
      else { const raw = await aiCall('plan', pvAiPlanPrompt(), pl, tok); if (!raw) return; plan = normPlan(raw); }
      st.plan = {understanding:plan.understanding, questions:plan.questions};
      if (plan.questions.length && !mode && st.round < 1){ st.ask = plan.questions.map(x => ({q:x.q, options:x.options, a:''})); st.round = 1; st.pending = plan; return; }
      st.ask = null; delete st.pending;
      if (!plan.pieces.length){ st.note = plan.understanding || L('La IA no propuso ninguna tabla ni gráfico.', 'AI did not propose any table or chart.'); return; }
      step('build'); const B = pvAiBuild(plan, src0);
      if (!B.pieces.length){ st.note = L('La IA no propuso una configuración utilizable.', 'AI did not provide a usable configuration.') + (B.bad.why.length ? ' (' + B.bad.why.slice(0, 4).join('; ') + ')' : ''); return; }
      B.checked = false; B.comment = '';
      for (let round = 0; round < 2; round++){ step('check');
        let res = null; try { res = await aiCall('check', pvAiCheckPrompt(), {request:q, understanding:plan.understanding, profile, pieces:B.pieces.map(pieceOut)}, tok); } catch(e){ if (e === CANCEL) throw e; A.toast(L('No se pudo comprobar el resultado: ', 'Could not check the result: ') + (e.message || e)); break; }
        if (!res) { if (tok !== aiTok) return; break; }
        B.comment = String(res.comment || '').slice(0, 4000); const fx = Array.isArray(res.fixes) ? res.fixes : [];
        if (!fx.length){ B.checked = true; break; }
        if (!pvAiFix(B, fx, src0)) { B.checked = true; break; } }
      st.build = {understanding:plan.understanding, tab:plan.tab, pieces:B.pieces, calc:B.calc, comment:B.comment, checked:B.checked, bad:B.bad};
      st.sel = B.pieces.map(() => true); st.dest = st.dest && (st.dest === 'panel' || st.dest === 'only' || st.dest === 'new' && A.newTarget || A.targets && A.targets().some(t => t.id === st.dest)) ? st.dest : A.newTarget ? 'new' : 'panel';
      st.tab = plan.tab || q.slice(0, 40); st.withNote = st.withNote !== false; st.peek = null;
    } catch(e){ if (e !== CANCEL && tok === aiTok) A.alert(e && e.message || String(e)); }
    finally { if (tok === aiTok){ pvAiBusy = false; st.step = ''; A.saveUi(); A.render(); } }
  }
  K.pvAiRun = pvAiRun;
  // aplica las piezas marcadas: campos calculados, una vista por pieza, tarjetas en el destino y comentario; un solo «Deshacer»
  async function pvAiApplyPlan(){
    const u = U(), st = AIST(), B = st.build; if (!B || pvAiBusy) return;
    const pcs = B.pieces.filter((p, i) => st.sel[i] !== false); if (!pcs.length) return A.alert(L('Marca al menos una pieza.', 'Tick at least one piece.'));
    let dest = st.dest || 'panel'; if (dest === 'new' && !A.newTarget || dest !== 'panel' && dest !== 'only' && dest !== 'new' && !(A.targets && A.targets().some(t => t.id === dest))) dest = 'panel';
    let note = '', title = L('Comentario de la IA', 'AI comment');
    if (st.withNote !== false && dest !== 'only'){
      if (B.checked && B.comment && pcs.length === B.pieces.length) note = B.comment;
      else { const tok = ++aiTok; pvAiBusy = true; st.step = 'write'; A.render();
        try { const r = await aiCall('write', pvAiWritePrompt(), {request:st.q, understanding:B.understanding, pieces:pcs.map(p => pieceOut(p, B.pieces.indexOf(p)))}, tok); if (tok !== aiTok) return; if (r){ note = String(r.comment || r.text || '').slice(0, 4000); if (r.title) title = String(r.title).slice(0, 80); } }
        catch(e){ note = B.comment || ''; A.toast(L('No se pudo redactar el comentario: ', 'Could not write the comment: ') + (e.message || e)); }
        finally { if (tok === aiTok){ pvAiBusy = false; st.step = ''; } } } }
    const s = S(), rec = {cfg:clone(cfg()), viewId:u.pvViewId || null, views:[], calc:[], cards:[], sent:null};
    const used = new Set(pcs.flatMap(p => [...p.cfg.vals.map(v => v.m), ...p.cfg.rules.map(r => r.m), ...Object.values(p.cfg.flt).map(x => x.val && x.val.m)]));
    const need = new Set(); const addDeps = id => { const c = B.calc.find(x => x.id === id); if (!c || need.has(id)) return; need.add(id); cfParse(c.f).refs.forEach(addDeps); }; used.forEach(addDeps);
    B.calc.filter(c => need.has(c.id) && !s.calc.some(x => x.id === c.id)).forEach(c => { s.calc.push(clone(c)); rec.calc.push(c.id); });
    const V = s.views, mkName = base => { let name = base, n = 2; while (V.some(v => v.name === name)) name = `${base} (${n++})`; return name; };
    const made = pcs.map(p => { const v = {id:uid(), name:mkName(p.title), cfg:clone(pvNorm(clone(p.cfg)))}; V.push(v); rec.views.push(v.id); return {v, p}; });
    const cards = made.map(({v, p}) => ({id:uid(), k:'view', ref:v.id, w:p.kind === 'chart' ? 6 : p.sum && p.sum.nCols > 6 ? 12 : 6, show:p.kind === 'chart' ? p.chart || 'col' : 'table'}));
    if (note) cards.unshift({id:uid(), k:'note', title, text:note, w:12, aiq:true});
    let where = L('vistas guardadas', 'saved views');
    if (dest === 'panel'){ const I = items(true); cards.forEach(c => I.push(c)); rec.cards = cards.map(c => c.id); where = L('el Panel', 'the Dashboard'); }
    else if (dest !== 'only'){ let id = dest; if (dest === 'new'){ id = A.newTarget(String(st.tab || '').trim() || L('Análisis IA', 'AI analysis')); }
      const tn = ((A.targets ? A.targets() : []).find(t => t.id === id) || {}).name || ''; cards.forEach((c, i) => A.sendTo(id, c, (made[note ? i - 1 : i] || {}).v)); rec.sent = {target:id, ids:cards.map(c => c.id), newTab:dest === 'new'}; where = `«${tn}»`; }
    u.pv = pvNorm(clone(made[0].v.cfg)); u.pvViewId = made[0].v.id; u.pvOpen = null; u.pvPrev = rec;
    st.note = L(`Aplicadas ${made.length} ${made.length === 1 ? 'pieza' : 'piezas'} en ${where}${note ? ' con comentario' : ''}.`, `Applied ${made.length} ${made.length === 1 ? 'piece' : 'pieces'} to ${where}${note ? ' with a comment' : ''}.`);
    st.build = null; st.ask = null; A.saveUi(); A.commit(); A.toast(st.note);
  }
  function pvAiUndo(){
    const u = U(), rec = u.pvPrev; if (!rec) return; const s = S(), drop = (arr, f) => { if (!Array.isArray(arr)) return; for (let i = arr.length - 1; i >= 0; i--) if (f(arr[i])) arr.splice(i, 1); };
    u.pv = pvNorm(clone(rec.cfg)); u.pvViewId = rec.viewId || null; let ch = false;
    if (rec.views && rec.views.length){ drop(s.views, v => rec.views.includes(v.id)); drop(s.panel.items, i => i.k === 'view' && rec.views.includes(i.ref)); ch = true; }
    if (rec.calc && rec.calc.length){ drop(s.calc, c => rec.calc.includes(c.id)); ch = true; }
    if (rec.cards && rec.cards.length){ drop(s.panel.items, i => rec.cards.includes(i.id)); ch = true; }
    if (rec.sent && A.unsend){ A.unsend(rec.sent.target, rec.sent.ids, rec.sent.newTab); ch = true; }
    delete u.pvPrev; AIST().note = ''; A.saveUi(); if (ch) A.commit(); else A.render();
  }
  K.pvAiApplyPlan = pvAiApplyPlan; K.pvAiUndo = pvAiUndo;
  // bloque «✨ Pedir a la IA» del análisis
  function pvAiBar(u){
    const st = AIST(), busy = pvAiBusy, steps = AI_STEPS(), si = steps.findIndex(x => x[0] === st.step);
    let h = `<div class="pvAi"><div class="row"><b>${L('✨ Pedir a la IA', '✨ Ask AI')}</b><input class="cell" data-ai-ask placeholder="${esc(L('p. ej. gasto por cuenta y mes de 2025, las 10 mayores en gráfico y la variación con el mes anterior en rojo si cae más de un 10 %', 'e.g. spend by account and month in 2025, top 10 as a chart and the change from the previous month in red if it drops more than 10 %'))}" value="${esc(st.q || '')}" ${busy ? 'disabled' : ''}>
      <label class="row tag pvAiThink" title="${esc(L('La IA dedica más tiempo a razonar (Gemini): tarda más pero elabora mejor el análisis', 'The AI spends more time reasoning (Gemini): slower but a more elaborate analysis'))}"><input type="checkbox" data-aithink ${u.pvAiThink ? 'checked' : ''}> ${L('Pensar más', 'Think more')}</label>
      ${busy ? `<button data-kit="pvAiStop">${L('Cancelar', 'Cancel')}</button>` : `<button class="primary" data-kit="pvAi">${L('Pedir', 'Ask')}</button>`}</div>`;
    if (busy) h += `<div class="pvAiSteps"><span class="pvAiSpin"></span><b>${u.pvAiThink ? L('Pensando a fondo…', 'Thinking hard…') : L('Pensando…', 'Thinking…')}</b>${steps.map(([k, l], i) => `<span class="${i === si ? 'on' : i < si ? 'done' : ''}">${i < si ? '✓ ' : ''}${esc(l)}</span>`).join('<i>→</i>')}</div>`;
    else if (st.ask){ h += `<div class="pvAiQ">${st.plan && st.plan.understanding ? `<p class="tag">${esc(st.plan.understanding)}</p>` : ''}<b>${L('Antes de seguir, la IA pregunta:', 'Before going on, the AI asks:')}</b>
      ${st.ask.map((x, i) => `<div class="pvAiQi"><div>${esc(x.q)}</div><div class="row" style="flex-wrap:wrap">${x.options.map(o => `<label class="row"><input type="radio" name="pvaiq${i}" data-aiq="${i}" value="${esc(o)}" ${x.a === o ? 'checked' : ''}> ${esc(o)}</label>`).join('')}
        <input class="cell" data-aiqt="${i}" placeholder="${esc(x.options.length ? L('u otra respuesta…', 'or another answer…') : L('Tu respuesta…', 'Your answer…'))}" value="${esc(x.options.includes(x.a) ? '' : x.a || '')}" style="width:220px"></div></div>`).join('')}
      <div class="row"><button class="primary" data-kit="pvAiAns">${L('Responder y seguir', 'Answer and continue')}</button><button data-kit="pvAiSkip">${L('Seguir sin responder', 'Continue without answering')}</button><button data-kit="pvAiDrop">${L('Descartar', 'Discard')}</button></div></div>`; }
    else if (st.build){ const B = st.build, n = B.pieces.filter((p, i) => st.sel[i] !== false).length, tg = A.targets ? A.targets() : [];
      const dopt = [['panel', L('Panel', 'Dashboard')], ...tg.map(t => [t.id, L('Pestaña: ', 'Tab: ') + t.name]), ...(A.newTarget ? [['new', L('Pestaña nueva…', 'New tab…')]] : []), ['only', L('Solo como vistas del análisis', 'Only as analysis views')]];
      const peek = i => { const r = B.pieces[i].sum; return `<tr class="pvAiPeek"><td></td><td colspan="4"><div class="tw"><table class="dtbl"><thead><tr>${r.head.map(x => `<th>${esc(x)}</th>`).join('')}</tr></thead><tbody>${r.rows.map(x => `<tr>${x.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}${r.total ? `<tr class="tot">${r.total.map(c => `<td>${esc(c)}</td>`).join('')}</tr>` : ''}</tbody></table></div>${r.nRows > r.rows.length ? `<span class="tag">${L(`Primeras ${r.rows.length} de ${r.nRows} filas`, `First ${r.rows.length} of ${r.nRows} rows`)}</span>` : ''}</td></tr>`; };
      h += `<div class="pvAiPlan">${B.understanding ? `<p class="tag">${esc(B.understanding)}</p>` : ''}<table class="pvAiP"><tbody>${B.pieces.map((p, i) => `<tr><td><input type="checkbox" data-aisel="${i}" ${st.sel[i] !== false ? 'checked' : ''}></td>
        <td><b>${p.kind === 'chart' ? '📊' : '▦'} ${esc(p.title)}</b>${p.kind === 'chart' ? ` <span class="tag">(${esc((SHOW().find(x => x[0] === p.chart) || [0, ''])[1])})</span>` : ''}${p.purpose ? `<div class="tag">${esc(p.purpose)}</div>` : ''}</td>
        <td class="tag">${p.sum.empty ? `<span class="pvAiWarn">⚠ ${L('sale vacía', 'empty')}</span>` : `${p.sum.nRows} ${L('filas', 'rows')} · ${p.sum.nCols} ${L('columnas', 'columns')}`}</td>
        <td class="tag">${p.fixed ? `<span class="pvAiFix">✓ ${L('Corregida', 'Fixed')}: ${esc(p.fixed)}</span>` : ''}</td><td><button class="ghost" data-kit="pvAiPeek" data-i="${i}">${st.peek === i ? L('Ocultar', 'Hide') : L('Ver', 'Preview')}</button></td></tr>${st.peek === i ? peek(i) : ''}`).join('')}</tbody></table>
        ${B.bad && B.bad.n ? `<p class="tag">${L(`Se ignoraron ${B.bad.n} elementos no válidos`, `Ignored ${B.bad.n} invalid items`)}${B.bad.why.length ? ': ' + esc(B.bad.why.slice(0, 5).join('; ')) : ''}.</p>` : ''}
        <div class="row pvAiDest" style="flex-wrap:wrap"><label class="row tag">${L('Destino', 'Destination')} <select class="cell" data-aidest style="width:auto">${dopt.map(([v, l]) => `<option value="${esc(v)}" ${st.dest === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
          ${st.dest === 'new' ? `<input class="cell" data-aitab value="${esc(st.tab || '')}" placeholder="${esc(L('Nombre de la pestaña', 'Tab name'))}" style="width:200px">` : ''}
          ${st.dest !== 'only' ? `<label class="row tag"><input type="checkbox" data-aicmt ${st.withNote !== false ? 'checked' : ''}> ${L('Añadir comentario de la IA con las cifras', 'Add an AI comment with the figures')}</label>` : ''}</div>
        ${B.comment ? `<details class="pvAiCmt"><summary class="tag">${L('Comentario propuesto', 'Proposed comment')}${B.checked ? '' : ' · ' + L('se redactará de nuevo con las piezas elegidas', 'it will be rewritten for the chosen pieces')}</summary><div>${esc(B.comment)}</div></details>` : ''}
        <div class="row"><button class="primary" data-kit="pvAiGo" ${n ? '' : 'disabled'}>${L(`Aplicar seleccionadas (${n})`, `Apply selected (${n})`)}</button><button data-kit="pvAiDrop">${L('Descartar', 'Discard')}</button></div></div>`; }
    if (!busy && (st.note || u.pvPrev)) h += `<div class="tag">${esc(st.note || '')}${u.pvPrev ? ` <button data-kit="pvAiUndo">${L('Deshacer', 'Undo')}</button>` : ''}</div>`;
    return h + '</div>';
  }
  const cfg = () => { const u = U(); u.pv = pvNorm(u.pv); return u.pv; };
  const zone = (P, z) => z === 'rows' ? P.rows : z === 'cols' ? P.cols : z === 'fz' ? P.fz : P.vals;
  const getSel = (P, k) => P.fz.includes(k) ? P.fsel[k] : (P.flt[k] || {}).sel;
  const setSel = (P, k, s) => { if (P.fz.includes(k)){ if (s) P.fsel[k] = s; else delete P.fsel[k]; } else { const F = P.flt[k] || (P.flt[k] = {}); if (s) F.sel = s; else delete F.sel; } };
  const valFltOn = x => !!x && (x.op === 'top' || x.op === 'bottom' || x.a != null && (x.op !== 'between' || x.b != null));
  const hasFlt = (P, k) => Array.isArray(getSel(P, k)) || !!(P.flt[k] && (P.flt[k].lbl && P.flt[k].lbl.txt.trim() || valFltOn(P.flt[k].val))) || !!(P.per[k] && (P.per[k].from || P.per[k].to || P.per[k].rel));
  const rowsOf = src => A.rows(src) || [];
  const srcLabel = src => (A.sources().find(s => s.id === src) || A.sources()[0] || {label:''}).label;
  K.srcLabel = srcLabel;
  // filas que pasan los filtros (búsqueda, zona Filtros, filtros de campo, rangos de meses y filtros de valor); skip = campo cuyo filtro no se aplica
  function filterRows(P, all, kf, skip){
    const tests = [], q = norm(P.q), F = P.flt || {}, RC = [...P.rows, ...P.cols];
    if (q){ const ds = dimsOf().slice(0, 6).map(d => d[2]); tests.push(o => norm(ds.map(f => f(o)).join(' ')).includes(q)); }
    P.fz.forEach(k => { if (k === skip) return; const al = P.fsel[k]; if (Array.isArray(al)){ const s = new Set(al.map(String)), f = kf(k); tests.push(o => s.has(f(o))); } });
    Object.keys(F).forEach(k => { if (k === skip) return; const x = F[k], f = kf(k);
      if (Array.isArray(x.sel) && !P.fz.includes(k)){ const s = new Set(x.sel); tests.push(o => s.has(f(o))); }
      if (x.lbl && String(x.lbl.txt || '').trim()){ const t = norm(x.lbl.txt), op = x.lbl.op, memo = new Map();
        tests.push(o => { const v = f(o); let r = memo.get(v); if (r === undefined){ const a = norm(lab(k, v)), b = norm(v); r = op === 'not' ? !a.includes(t) && !b.includes(t) : op === 'starts' ? a.startsWith(t) || b.startsWith(t) : op === 'eq' ? a === t || b === t : a.includes(t) || b.includes(t); memo.set(v, r); } return r; }); } });
    Object.keys(P.per || {}).forEach(k => { if (P.per[k].grp === 'ytd' && RC.includes(k)) return; const rg = rangeOf(P, k, all); if (rg) tests.push(o => rg.ok(rg.mon(o))); });
    let data = tests.length ? all.filter(o => { for (let i = 0; i < tests.length; i++) if (!tests[i](o)) return false; return true; }) : all;
    Object.keys(F).forEach(k => { const x = F[k].val; if (k === skip || !valFltOn(x) || !mea(x.m)) return;
      const f = kf(k), vv = P.vals.find(v => v.m === x.m), ag = vv ? vv.agg : 'sum', C = mctx([x.m]), by = new Map(), sc = mfmt(mea(x.m)) === 'pct' ? 100 : 1;
      data.forEach(o => { const key = f(o); let a = by.get(key); if (!a){ a = C.make(); by.set(key, a); } C.add(a, C.row(o)); });
      let tot = [...by].map(([key, a]) => [key, C.ev(x.m, ag, a)]), keep;
      if (x.op === 'top' || x.op === 'bottom'){ tot = tot.filter(t => t[1] != null).sort((p, r) => x.op === 'top' ? r[1] - p[1] : p[1] - r[1]); keep = new Set(tot.slice(0, x.n || 10).map(t => t[0])); }
      else { const a = x.a / sc, b = x.op === 'between' ? x.b / sc : a, lo = Math.min(a, b), hi = Math.max(a, b);
        keep = new Set(tot.filter(([, v]) => v != null && (x.op === 'gt' ? v > lo : x.op === 'lt' ? v < lo : v >= lo && v <= hi)).map(t => t[0])); }
      data = data.filter(o => keep.has(f(o))); });
    return data;
  }
  // valores de un campo con los demás filtros aplicados (para su panel de filtro)
  const fvals = (P, k) => { const all = rowsOf(P.src), kf = kfOf(P), f = kf(k); return [...new Set(filterRows(P, all, kf, k).map(f))].sort(cmp(k)); };
  const REST = '\u0000REST', SEP = '\u0001';
  function compute(P){
    activeSrc = P.src; granC.clear();
    const all = rowsOf(P.src), kf = kfOf(P), data = filterRows(P, all, kf), R = P.rows, V = P.vals;
    const cmpOn = !!(P.cmp && P.cols.includes(P.cmp.k)), C = cmpOn ? [P.cmp.k] : P.cols;
    const ctx = mctx(V.map(v => v.m)), cell = new Map(), rowT = new Map(), colT = new Map(), RF = R.map(kf), CF = C.map(kf), CMP = new Map([...R, ...C].map(k => [k, cmp(k)]));
    // acumulado del año: cada fila cuenta en su mes y en los siguientes del mismo año
    const xp = k => { const pr = P.per && P.per[k]; if (!pr || pr.grp !== 'ytd' || !monthly(k)) return null; const f = kf(k), ms = [...new Set(data.map(f))].filter(isMon).sort(), rg = rangeOf(P, k, all), nx = new Map();
      ms.forEach((m, i) => { const out = []; for (let j = i; j < ms.length && ms[j].slice(0, 4) === m.slice(0, 4); j++) if (!rg || rg.ok(ms[j])) out.push(ms[j]); nx.set(m, out); });
      return {next:v => nx.has(v) ? nx.get(v) : !rg || rg.ok(v) ? [v] : []}; };
    let ab = null;
    if (cmpOn){ const X0 = xp(C[0]), ks = [...new Set(X0 ? data.flatMap(o => X0.next(CF[0](o))) : data.map(CF[0]))].filter(v => v !== '').sort(CMP.get(C[0]));
      const a = ks.includes(P.cmp.a) ? P.cmp.a : ks[ks.length - 1], i = ks.indexOf(a), b = ks.includes(P.cmp.b) ? P.cmp.b : i > 0 ? ks[i - 1] : undefined; ab = {a, b, keys:ks}; }
    const RX = R.map(xp), CX = C.map((k, i) => { const x = xp(k); if (i || !ab) return x; const ok = v => v === ab.a || v === ab.b; return {next:v => (x ? x.next(v) : [v]).filter(ok)}; });
    const anyX = RX.some(Boolean) || CX.some(Boolean);
    const expand = (t, X) => { let out = [t]; X.forEach((x, i) => { if (x) out = out.flatMap(a => x.next(a[i]).map(v => { const b = a.slice(); b[i] = v; return b; })); }); return out; };
    const pre = (vs, n) => { const out = []; for (let i = 0; i <= n; i++) out.push(vs.length === 1 ? [vs[0].slice(0, i).join(SEP)] : [...new Set(vs.map(t => t.slice(0, i).join(SEP)))]); return out; };
    const put = (m, key, bv) => { let x = m.get(key); if (!x){ x = ctx.make(); m.set(key, x); } ctx.add(x, bv); };
    const build = (rows0, cm, rT, cT) => { for (let r = 0; r < rows0.length; r++){ const o = rows0[r], rk = RF.map(f => f(o)), ck = CF.map(f => f(o)), rv = anyX ? expand(rk, RX) : [rk], cv = anyX ? expand(ck, CX) : [ck]; if (!rv.length || !cv.length) continue;
      const bv = ctx.row(o); rv.forEach(t => rT.set(t.join(SEP), t)); cv.forEach(t => cT.set(t.join(SEP), t)); const rp = pre(rv, R.length), cp = pre(cv, C.length);
      for (let i = 0; i <= R.length; i++) for (const a of rp[i]) for (let j = 0; j <= C.length; j++) for (const b of cp[j]) put(cm, i + '\u0002' + j + '\u0002' + a + '\u0002' + b, bv); } };
    build(data, cell, rowT, colT);
    let restCell = null;
    const raw = (rp, cp, n) => { const a = rp.length && rp[0] === REST ? restCell && restCell.get(cp.length + '\u0002' + cp.join(SEP)) : cell.get(rp.length + '\u0002' + cp.length + '\u0002' + rp.join(SEP) + '\u0002' + cp.join(SEP)); return a ? ctx.ev(V[n].m, V[n].agg, a) : null; };
    const sortT = (m, keys) => { const cs = keys.map(k => CMP.get(k)); return [...m.values()].sort((a, b) => { for (let i = 0; i < keys.length; i++){ const r = cs[i](a[i], b[i]); if (r) return r; } return 0; }); };
    const sk = ab && ab.a != null ? [ab.a] : [], sv = (t, i) => raw([t], sk, i);
    const naturalRows = sortT(rowT, R), orderRows = rows => {
      if (!R.length || !P.sort) return rows; const c0 = CMP.get(R[0]);
      return rows.slice().sort((a, b) => { let d;
        if (P.sort.by === 'label') d = c0(a[0], b[0]);
        else { const x = sv(a[0], P.sort.i), y = sv(b[0], P.sort.i); d = x == null ? y == null ? 0 : 1 : y == null ? -1 : x < y ? -1 : x > y ? 1 : 0; }
        if (d && P.sort.dir === 'desc' && (P.sort.by !== 'val' || sv(a[0], P.sort.i) != null && sv(b[0], P.sort.i) != null)) d = -d;
        return d || c0(a[0], b[0]); });
    };
    let rows = orderRows(naturalRows), excluded = [];
    if (R.length && P.top){ const groups = [...new Set(rows.map(r => r[0]))]; if (groups.length > P.top){ excluded = groups.slice(P.top); const keep = new Set(groups.slice(0, P.top)); rows = rows.filter(r => keep.has(r[0]));
      if (P.rest){ rows.push([REST, ...R.slice(1).map(() => '')]); const ex = new Set(excluded), f0 = RF[0]; restCell = new Map();
        data.forEach(o => { if (!ex.has(f0(o))) return; const ck = CF.map(f => f(o)), cv = anyX ? expand(ck, CX) : [ck]; if (!cv.length) return; const bv = ctx.row(o), cp = pre(cv, C.length); for (let j = 0; j <= C.length; j++) for (const b of cp[j]) put(restCell, j + '\u0002' + b, bv); }); } } }
    // «Mostrar como»: el «anterior» es el elemento anterior del campo de periodo en columnas (o en filas); sin periodo, el campo más interno de columnas
    const SH = cmpOn ? V.map(() => 'val') : V.map(v => v.show || 'val');
    const ax = (() => { if (!SH.some(s => s !== 'val')) return null; let i = C.findIndex(k => dgran(k)); if (i >= 0) return {c:true, i}; i = R.findIndex(k => dgran(k)); if (i >= 0) return {c:false, i}; return C.length ? {c:true, i:C.length - 1} : R.length ? {c:false, i:R.length - 1} : null; })();
    const ord = ax ? [...new Set([...(ax.c ? colT : rowT).values()].map(t => t[ax.i]))].sort(CMP.get((ax.c ? C : R)[ax.i])) : [], oi = new Map(ord.map((v, i) => [v, i]));
    // si el campo del «anterior» tiene un rango de meses, el periodo anterior (o el del año anterior) se busca también fuera del rango
    let cellP = null, ordP = ord, oiP = oi; const axK = ax && (ax.c ? C : R)[ax.i];
    if (ax && SH.some(s => ['diff', 'diffPct', 'yoy', 'yoyPct'].includes(s)) && P.per[axK] && P.per[axK].grp !== 'ytd' && rangeOf(P, axK, all)){
      const P2 = Object.assign({}, P, {per:Object.assign({}, P.per, {[axK]:P.per[axK].grp ? {grp:P.per[axK].grp} : {}})}), rT = new Map(), cT = new Map(); cellP = new Map(); build(filterRows(P2, all, kf), cellP, rT, cT);
      ordP = [...new Set([...(ax.c ? cT : rT).values()].map(t => t[ax.i]))].sort(CMP.get(axK)); oiP = new Map(ordP.map((v, i) => [v, i])); }
    const rawP = (rp, cp, n) => { if (!cellP) return raw(rp, cp, n); const a = cellP.get(rp.length + '\u0002' + cp.length + '\u0002' + rp.join(SEP) + '\u0002' + cp.join(SEP)); return a ? ctx.ev(V[n].m, V[n].agg, a) : null; };
    const at = (rp, cp, t2, n) => ax.c ? rawP(rp, t2, n) : rawP(t2, cp, n);
    const runM = new Map(), run = (rp, cp, n) => { const t = ax.c ? cp : rp; if (t.length <= ax.i || !oi.has(t[ax.i])) return raw(rp, cp, n); const key = n + '\u0002' + rp.length + '\u0002' + cp.length + '\u0002' + rp.join(SEP) + '\u0002' + cp.join(SEP); if (runM.has(key)) return runM.get(key);
      const i = oi.get(t[ax.i]), x = raw(rp, cp, n); let s = x; if (i > 0){ const t2 = t.slice(); t2[ax.i] = ord[i - 1]; const p = ax.c ? run(rp, t2, n) : run(t2, cp, n); s = p == null ? x : x == null ? p : p + x; } runM.set(key, s); return s; };
    let sib = null; const rkM = new Map(), rank = (rp, cp, n) => { if (!rp.length || rp[0] === REST) return null; const x = raw(rp, cp, n); if (x == null) return null;
      if (!sib){ sib = new Map(); rowT.forEach(t => { for (let l = 0; l < t.length; l++){ const pk = l + '\u0002' + t.slice(0, l).join(SEP); let s = sib.get(pk); if (!s){ s = new Set(); sib.set(pk, s); } s.add(t[l]); } }); }
      const par = rp.slice(0, -1), key = n + '\u0002' + par.length + '\u0002' + par.join(SEP) + '\u0002' + cp.length + '\u0002' + cp.join(SEP); let arr = rkM.get(key);
      if (!arr){ const s = sib.get(par.length + '\u0002' + par.join(SEP)); arr = s ? [...s].map(v => raw([...par, v], cp, n)).filter(v => v != null).sort((a, b) => b - a) : []; rkM.set(key, arr); }
      let lo = 0; while (lo < arr.length && arr[lo] > x) lo++; return lo + 1; };
    let val = (rp, cp, n) => { const s = SH[n]; if (s === 'val') return raw(rp, cp, n); const x = raw(rp, cp, n);
      if (s === 'pct'){ const g = raw([], [], n); return x == null || !g ? null : x / g; }
      if (s === 'pctRow'){ const g = raw(rp, [], n); return x == null || !g ? null : x / g; }
      if (s === 'pctCol'){ const g = raw([], cp, n); return x == null || !g ? null : x / g; }
      if (s === 'rank') return rank(rp, cp, n);
      if (!ax) return null; if (s === 'run') return run(rp, cp, n);
      const t = ax.c ? cp : rp; if (t.length <= ax.i || !oi.has(t[ax.i])) return null;
      let pk; if (s === 'yoy' || s === 'yoyPct'){ const y = pyoy(t[ax.i]); pk = y != null && oiP.has(y) ? y : null; } else { const i = oiP.get(t[ax.i]); pk = i > 0 ? ordP[i - 1] : null; }
      if (pk == null) return null; const t2 = t.slice(); t2[ax.i] = pk; const p = at(rp, cp, t2, n);
      if (s === 'diff' || s === 'yoy') return x == null && p == null ? null : (x || 0) - (p || 0);
      return x == null || !p ? null : (x - p) / Math.abs(p); };
    let cols = sortT(colT, C), withTot = C.length > 0, pf = (ct, n) => SHOW_PCT.includes(SH[n]) ? 'pct' : SH[n] === 'rank' ? 'int' : null;
    if (cmpOn){ const k = C[0], mk = (id, t) => '\u0003' + id + '\u0004' + t;
      cols = [[mk('a', `${L('Actual', 'Current')} · ${ab.a != null ? lab(k, ab.a) : '—'}`)], [mk('b', `${L('Anterior', 'Previous')} · ${ab.b != null ? lab(k, ab.b) : '—'}`)], [mk('d', L('Diferencia', 'Difference'))], [mk('p', L('% variación', '% change'))]]; withTot = false;
      val = (rp, cp, n) => { if (!cp.length) return null; const id = cp[0][1], x = ab.a == null ? null : raw(rp, [ab.a], n), y = ab.b == null ? null : raw(rp, [ab.b], n);
        return id === 'a' ? x : id === 'b' ? y : id === 'd' ? x == null && y == null ? null : (x || 0) - (y || 0) : x == null || !y ? null : (x - y) / Math.abs(y); };
      pf = ct => ct.length && ct[0][1] === 'p' ? 'pct' : null; }
    // filas de datos que forman una celda (rp = claves de fila, cp = claves de columna; prefijos, como en los subtotales)
    const exSet = new Set(excluded), detail = (rp, cp) => {
      let cps = [cp]; if (cmpOn){ if (!cp.length) return []; const id = String(cp[0])[1]; cps = (id === 'a' ? [ab.a] : id === 'b' ? [ab.b] : [ab.a, ab.b]).filter(v => v != null).map(v => [v]); }
      const rest = rp.length && rp[0] === REST, pre = (t, p) => { for (let i = 0; i < p.length; i++) if (t[i] !== p[i]) return false; return true; };
      return data.filter(o => { if (rest){ if (!exSet.has(RF[0](o))) return false; } const rk = RF.map(f => f(o)), ck = CF.map(f => f(o)), rv = anyX ? expand(rk, RX) : [rk], cv = anyX ? expand(ck, CX) : [ck];
        return (rest ? rv.length > 0 : rv.some(t => pre(t, rp))) && cv.some(t => cps.some(p => pre(t, p))); }); };
    return {data, all, rows, cols, C, withTot, val, raw, pf, M:V.map(v => ctx.MM.get(v.m)), cmp:ab, detail, ctx};
  }
  K.compute = compute;
  K.grid = (P, X) => grid(P, X);
  function grid(P, X){
    const R = P.rows, C = X.C, V = P.vals, cols = (C.length ? X.cols : [[]]).slice(0, 300), withTot = X.withTot, body = [];
    const vh = ct => !(ct.length && String(ct[0]).charCodeAt(0) === 3 && 'dp'.includes(ct[0][1])), vrow = rp => [...cols.flatMap(ct => V.map((_, n) => ({v:X.val(rp, ct, n), n, ct, heat:vh(ct)}))), ...(withTot ? V.map((_, n) => ({v:X.val(rp, [], n), n, ct:[], tot:true})) : [])];
    if (!R.length) body.push({lv:-1, rp:[], labels:[L('Total', 'Total')], cells:vrow([])});
    else { let prev = [], hide = null; const FO = P.fold, folded = (l, key) => { const base = !!FO && FO.d != null && l >= FO.d; return FO && FO.o.includes(key) ? !base : base; };
      // un grupo plegado oculta sus subgrupos y filas; su subtotal se ve aunque «subtotales» esté desmarcado
      const under = key => hide !== null && (key + SEP).startsWith(hide + SEP);
      X.rows.forEach(t => { let ch = false, isRest = t[0] === REST;
        for (let l = 0; l < R.length - 1; l++) if (!isRest && (ch || prev[l] !== t[l])){ ch = true; const rp = t.slice(0, l + 1), key = rp.join(SEP);
          if (hide !== null && !under(key)) hide = null; if (hide !== null) continue;
          const fd = folded(l, key); body.push({lv:l, grp:true, rp, key, fold:fd ? 'c' : 'o', labels:R.map((k, i) => i === l ? lab(k, t[i]) : ''), cells:P.sub || fd ? vrow(rp).map(c => ({...c, heat:false})) : vrow(rp).map(c => ({...c, v:null}))});
          if (fd) hide = key; }
        prev = t; const tk = t.join(SEP); if (isRest || hide !== null && !under(tk)) hide = null; if (hide !== null) return;
        body.push({lv:R.length - 1, rest:isRest, rp:t, labels:R.map((k, i) => isRest ? (i === 0 ? L('Resto', 'Rest') : '') : i === R.length - 1 ? lab(k, t[i]) : ''), full:R.map((k, i) => isRest ? (i === 0 ? L('Resto', 'Rest') : '') : lab(k, t[i])), cells:vrow(t)}); }); }
    return {cols, C, withTot, body, foot:R.length ? vrow([]).map(c => ({...c, heat:false})) : null, truncated:C.length && X.cols.length > 300 ? X.cols.length : 0};
  }
  const pvFmt = (v, P, c, X) => { if (v == null || typeof v === 'number' && !isFinite(v)) return ''; const f = X.pf(c.ct || [], c.n); if (f === 'pct') return fmtv(v, 'pct'); if (f === 'int') return A.fmtN(v, 0);
    const vv = P.vals[c.n]; if (vv.m === 'n' || vv.agg === 'cnt') return A.fmtN(v, 0); const g = mfmt(X.M[c.n]); if (g === 'f4') return A.fmtN(v, 4); if (g === 'pct') return fmtv(v, 'pct'); if (g === 'num') return A.fmtN(v, 2); return A.fmt(v); };
  // colores por umbral: color ('g'|'a'|'r') de la primera regla que cumple la cifra que se ve (los % en unidades de %)
  const RCLR = {g:{bg:'#DCFCE7', fg:'#166534', css:'rgba(34,197,94,.22)', v:'--pos'}, a:{bg:'#FEF3C7', fg:'#92400E', css:'rgba(245,158,11,.26)', v:'--warn'}, r:{bg:'#FEE2E2', fg:'#991B1B', css:'rgba(239,68,68,.22)', v:'--neg'}};
  const ruleHit = (P, X, c) => { const RL = P.rules; if (!RL || !RL.length || typeof c.v !== 'number' || !isFinite(c.v)) return null; const vv = P.vals[c.n]; if (!vv) return null;
    const f = X.pf(c.ct || [], c.n) || (mfmt(X.M[c.n]) === 'pct' ? 'pct' : ''), x = f === 'pct' ? Math.round(c.v * 1e8) / 1e6 : c.v;
    for (const r of RL){ if (r.m && r.m !== vv.m || r.s && (vv.show || 'val') !== r.s) continue; const a = r.a, b = r.b;
      const hit = r.op === 'neg' ? x < 0 : r.op === 'pos' ? x > 0 : a == null ? false : r.op === 'gt' ? x > a : r.op === 'lt' ? x < a : b == null ? false : x >= Math.min(a, b) && x <= Math.max(a, b);
      if (hit) return r.c; }
    return null; };
  K.ruleHit = ruleHit;
  // nombre de columna para la tabla / Excel
  const colHead = (G, ct, v, V) => [...ct.map((x, i) => lab(G.C[i], x)), V.length > 1 || !G.C.length ? valName(v) : ''].filter(Boolean).join(' · ');
  function headHTML(P, G){
    const R = P.rows, C = G.C, V = P.vals, nH = Math.max(1, C.length + (V.length > 1 || !C.length ? 1 : 0)); let h = '';
    for (let i = 0; i < nH; i++){
      let tr = i === 0 ? (R.length ? R.map(k => `<th rowspan="${nH}">${esc(dim(k)[1])}</th>`).join('') : `<th rowspan="${nH}"></th>`) : '';
      if (i < C.length){ let a = 0; while (a < G.cols.length){ const pre = G.cols[a].slice(0, i + 1).join('\u0001'); let b = a; while (b < G.cols.length && G.cols[b].slice(0, i + 1).join('\u0001') === pre) b++;
          tr += `<th class="num cgh" colspan="${(b - a) * V.length}">${esc(lab(C[i], G.cols[a][i]))}</th>`; a = b; }
        if (i === 0 && G.withTot) tr += `<th class="num bl" colspan="${V.length}" rowspan="${C.length}">Total</th>`; }
      else tr += [...G.cols.map(() => 0), ...(G.withTot ? [0] : [])].map((_, ci) => V.map(v => `<th class="num${G.withTot && ci === G.cols.length ? ' bl' : ''}">${esc(V.length > 1 || !C.length ? valName(v) : '')}</th>`).join('')).join('');
      h += `<tr>${tr}</tr>`; }
    return h;
  }
  const chip = (src, label, used, extra = '') => `<span class="pvchip${used ? ' used' : ''}" draggable="true" data-drag="${esc(src)}" title="${esc(L('Arrástralo a Filas, Columnas, Valores o Filtros (o haz clic para añadirlo)', 'Drag it to Rows, Columns, Values or Filters (or click to add it)'))}">${extra}${esc(label)}</span>`;
  const GRP_SHORT = () => ({m:L('mes', 'month'), q:L('trim.', 'qtr'), y:L('año', 'year'), ytd:L('acum. año', 'YTD')});
  // panel ▾ de un campo: valores con buscador, filtro de etiqueta, filtro de valor y, si es de periodo, agrupación y rango de meses
  function filterPanel(P, k, all){
    const u = U(), d = dim(k), inFz = P.fz.includes(k), F = P.flt[k] || {}, sel = getSel(P, k), g = dgran(k), pr = P.per[k] || {}, q = norm(u.pvFq || ''), ek = esc(k);
    const vals = fvals(P, k), shown = vals.slice(0, 1000);
    const opt = (list, cur) => list.map(([v, l]) => `<option value="${esc(v)}" ${String(cur ?? '') === v ? 'selected' : ''}>${esc(l)}</option>`).join('');
    let per = '';
    if (g === 'm' || g === 'd'){ const ms = [...new Set(all.map(o => { const v = String(d[2](o) ?? ''); return MRE.test(v) ? v.slice(0, 7) : ''; }).filter(Boolean))].sort(), mo = [['', '—'], ...ms.map(m => [m, monLab(m)])], rg = rangeOf(P, k, all);
      per = `<div class="pvfsec"><b>${L('Periodo', 'Period')}</b><label>${L('Agrupar por', 'Group by')} <select class="cell" data-kitf="pgrp" data-k="${ek}">${opt([['', g === 'd' ? L('Fecha (sin agrupar)', 'Date (ungrouped)') : L('Mes', 'Month')], ...(g === 'd' ? [['m', L('Mes', 'Month')]] : []), ['q', L('Trimestre', 'Quarter')], ['y', L('Año', 'Year')], ['ytd', L('Acumulado del año (YTD)', 'Year to date (YTD)')]], pr.grp)}</select></label>
        <label>${L('Desde', 'From')} <select class="cell" data-kitf="pfrom" data-k="${ek}">${opt(mo, pr.from)}</select></label><label>${L('Hasta', 'To')} <select class="cell" data-kitf="pto" data-k="${ek}">${opt(mo, pr.to)}</select></label>
        <span class="seg">${[['l3', L('Últimos 3 meses', 'Last 3 months')], ['l6', L('Últimos 6', 'Last 6')], ['l12', L('Últimos 12', 'Last 12')], ['cy', L('Año en curso', 'Current year')], ['', L('Todo', 'All')]].map(([v, l]) => `<button data-kit="pvRel" data-k="${ek}" data-v="${v}" class="${v ? pr.rel === v ? 'on' : '' : !pr.rel && !pr.from && !pr.to ? 'on' : ''}">${l}</button>`).join('')}</span>
        ${rg && ms.length ? `<span class="tag">${esc(monLab(rg.from || ms[0]))} – ${esc(monLab(rg.to || ms[ms.length - 1]))}${pr.rel ? ' · ' + L('respecto al último mes con datos', 'relative to the latest month with data') : ''}</span>` : ''}</div>`; }
    const lf = F.lbl || {}, vf = F.val || {}, top = vf.op === 'top' || vf.op === 'bottom', ms2 = measOf(), mOrd = [...P.vals.map(v => v.m), ...ms2.map(m => m[0])].filter((x, i, a) => a.indexOf(x) === i);
    const lbl = `<div class="pvfsec"><b>${L('Etiqueta', 'Label')}</b><select class="cell" data-kitf="flbl" data-k="${ek}">${opt([['', '—'], ['has', L('contiene', 'contains')], ['not', L('no contiene', 'does not contain')], ['starts', L('empieza por', 'begins with')], ['eq', L('es igual a', 'equals')]], lf.op)}</select>
      <input class="cell" data-kitf="flblt" data-k="${ek}" value="${esc(lf.txt || '')}" placeholder="${esc(L('texto', 'text'))}" style="width:170px"></div>`;
    const vfl = `<div class="pvfsec"><b>${L('Valor', 'Value')}</b><select class="cell" data-kitf="fvop" data-k="${ek}">${opt([['', '—'], ['gt', L('mayor que', 'greater than')], ['lt', L('menor que', 'less than')], ['between', L('entre', 'between')], ['top', L('N primeros', 'Top N')], ['bottom', L('N últimos', 'Bottom N')]], vf.op)}</select>
      ${vf.op ? `<select class="cell" data-kitf="fvm" data-k="${ek}" style="max-width:240px">${opt(mOrd.map(m => [m, (ms2.find(x => x[0] === m) || [0, m])[1]]), vf.m)}</select>${top ? `<label>N <input class="cell" type="number" min="1" max="1000" style="width:70px" data-kitf="fvn" data-k="${ek}" value="${vf.n || 10}"></label>` : `<input class="cell" style="width:110px" data-kitf="fva" data-k="${ek}" value="${vf.a == null ? '' : vf.a}" placeholder="0">${vf.op === 'between' ? ` ${L('y', 'and')} <input class="cell" style="width:110px" data-kitf="fvb" data-k="${ek}" value="${vf.b == null ? '' : vf.b}" placeholder="0">` : ''}${mfmt(mea(vf.m)) === 'pct' ? ' %' : ''}`}` : ''}
      <span class="tag">${L('sobre el total de cada elemento', 'on the total of each item')}</span></div>`;
    const list = `<div class="pvfsec"><b>${L('Elementos', 'Items')}</b><input class="cell" data-kitfq="1" placeholder="${esc(L('Buscar…', 'Search…'))}" value="${esc(u.pvFq || '')}" style="width:190px">
      <button data-kit="pvFall" data-k="${ek}">${L('Seleccionar todo', 'Select all')}</button><button data-kit="pvFnone" data-k="${ek}">${L('Ninguno', 'None')}</button><span class="tag">${Array.isArray(sel) ? `${sel.filter(v => vals.includes(v)).length} / ${vals.length}` : `${L('todos', 'all')} (${vals.length})`}</span></div>
      <div class="pvfvals">${shown.map(v => { const t = lab(k, v), nt = norm(t + ' ' + v); return `<label class="row" data-t="${esc(nt)}"${q && !nt.includes(q) ? ' hidden' : ''}><input type="checkbox" data-kitf="fv" data-v="${esc(v)}" data-k="${ek}" ${!Array.isArray(sel) || sel.includes(v) ? 'checked' : ''}> ${esc(t)}</label>`; }).join('')}</div>
      ${vals.length > shown.length ? `<p class="tag">${L(`Se muestran 1000 de ${vals.length}: usa el buscador o el filtro de etiqueta.`, `Showing 1000 of ${vals.length}: use the search or the label filter.`)}</p>` : ''}`;
    return `<div class="pvfilter"><div class="ehead"><b>${L('Campo', 'Field')} · ${esc(d[1])}</b>${inFz ? `<span class="tag">${L('(zona Filtros)', '(Filters zone)')}</span>` : ''}<span class="sp"></span>
      ${hasFlt(P, k) ? `<button data-kit="pvFclr" data-k="${ek}">${L('Quitar filtros', 'Clear filters')}</button>` : ''}<button class="primary" data-kit="pvFclose">${L('Cerrar', 'Close')}</button></div>${per}${lbl}${vfl}${list}</div>`;
  }
  K.pivotView = () => {
    const P = cfg(), u = U(), srcs = A.sources();
    const aiOn = !!A.aiAsk || pvAimock(), aiBar = aiOn ? pvAiBar(u) : '';
    const X = compute(P), all = X.all, G = grid(P, X), V = P.vals, used = new Set([...P.rows, ...P.cols, ...P.fz]), kf = kfOf(P);
    const views = S().views, cur = views.find(v => v.id === u.pvViewId), modified = cur && JSON.stringify(pvNorm(cur.cfg)) !== JSON.stringify(P), pinned = cur && (S().panel.items || []).some(i => i.k === 'view' && i.ref === cur.id);
    activeSrc = P.src;   // pvNorm de la vista guardada cambia el origen activo
    const SHL = PV_SHOW();
    const zn = (z, title, hint) => { const a = zone(P, z);
      return `<div class="pvzone" data-zone="${z}"><div class="pvzh">${title}</div><div class="pvzb">${a.map((it, i) => {
        if (z === 'vals'){ const m = mea(it.m); return `<span class="pvchip val" draggable="true" data-drag="z:vals:${i}" data-i="${i}">${calcOf(m) ? '<i class="pvcf">ƒ</i>' : `<select data-kitf="agg" data-i="${i}">${PV_AGG().map(([k, l]) => `<option value="${k}" ${it.agg === k ? 'selected' : ''}>${l}</option>`).join('')}</select> `}${esc(m[1])}
          <select class="pvshow${it.show ? ' on' : ''}" data-kitf="vshow" data-i="${i}" title="${esc(L('Mostrar como', 'Show as'))}">${SHL.map(([k, l]) => `<option value="${k}" ${(it.show || 'val') === k ? 'selected' : ''}>${esc(k === 'val' ? L('como valor', 'as value') : l)}</option>`).join('')}</select><button class="x" data-kit="pvRm" data-zone="vals" data-i="${i}">×</button></span>`; }
        const f = hasFlt(P, it), pr = P.per[it] || {}, gs = pr.grp && monthly(it) ? GRP_SHORT()[pr.grp] : '', sel = getSel(P, it), nAll = z === 'fz' ? new Set(all.map(kf(it))).size : 0;
        const badge = z === 'fz' ? ` <b>${Array.isArray(sel) ? `${sel.length}/${nAll}` : L('todos', 'all')}</b>` : f ? ' <b>⧩</b>' : '';
        return `<span class="pvchip${f ? ' filtered' : ''}${u.pvOpen === it ? ' open' : ''}" draggable="true" data-drag="z:${z}:${i}" data-i="${i}"><a href="#" data-kit="pvFopen" data-k="${esc(it)}" title="${esc(L('Filtrar, agrupar o elegir los meses de este campo', 'Filter, group or choose the months of this field'))}">${esc(dim(it)[1])}${gs ? ` <span class="pvg">${esc(gs)}</span>` : ''}${badge} ▾</a><button class="x" data-kit="pvRm" data-zone="${z}" data-i="${i}">×</button></span>`; }).join('') || `<span class="tag">${hint}</span>`}</div></div>`; };
    const fp = u.pvOpen && used.has(u.pvOpen) ? filterPanel(P, u.pvOpen, all) : '';
    const R = P.rows, lead = Math.max(1, R.length);
    const mx = V.map((_, n) => Math.max(0, ...G.body.filter(r=>!r.rest).flatMap(r => r.cells.filter(c => c.n === n && c.heat && c.v != null).map(c => Math.abs(c.v)))));
    const td = (c, dc) => { const rc = ruleHit(P, X, c), a = !rc && !c.rest && c.heat && P.heat && c.v != null && mx[c.n] ? Math.round(Math.abs(c.v) / mx[c.n] * 38) : 0, neg = !rc && c.v != null && c.v < 0 && X.pf(c.ct || [], c.n) === 'pct';
      const st = rc ? `background:${RCLR[rc].css};color:var(${RCLR[rc].v},${RCLR[rc].fg});font-weight:600` : a ? `background:color-mix(in srgb, var(--accent) ${a}%, transparent)` : '';
      return `<td class="num${c.tot ? ' bl' : ''}${neg ? ' pvneg' : ''}" data-dc="${dc}"${st ? ` style="${st}"` : ''}>${c.tot ? '<b>' : ''}${pvFmt(c.v, P, c, X)}${c.tot ? '</b>' : ''}</td>`; };
    lastPv = {P, X, G};
    const fold = (r, ri, i) => r.grp && i === r.lv ? `<a href="#" class="pvfold" data-kit="pvFold" data-g="${ri}" title="${esc(r.fold === 'c' ? L('Desplegar', 'Expand') : L('Plegar', 'Collapse'))}">${r.fold === 'c' ? '▸' : '▾'}</a>` : '';
    const body = G.body.map((r, ri) => `<tr class="${r.grp ? 'grp' : ''}${r.fold === 'c' ? ' pvfolded' : ''}">${R.length ? r.labels.map((l, i) => `<td>${fold(r, ri, i)}${esc(l)}</td>`).join('') : `<td><b>${esc(r.labels[0])}</b></td>`}${r.cells.map((c, ci) => td({...c, rest:r.rest}, ri + ':' + ci)).join('')}</tr>`).join('');
    const foot = G.foot ? `<tfoot><tr><td colspan="${lead}">Total</td>${G.foot.map((c, ci) => { const rc = ruleHit(P, X, c); return `<td class="num${c.tot ? ' bl' : ''}" data-dc="f:${ci}"${rc ? ` style="background:${RCLR[rc].css};color:var(${RCLR[rc].v},${RCLR[rc].fg})"` : ''}>${pvFmt(c.v, P, c, X)}</td>`; }).join('')}</tr></tfoot>` : '';
    const fl = [...P.rows, ...P.cols].filter(k => hasFlt(P, k)).map(k => dim(k)[1]);
    const sum = [[L('Filtros', 'Filters'), [...P.fz.map(k => dim(k)[1] + (Array.isArray(P.fsel[k]) ? ` (${P.fsel[k].length})` : '')), ...fl.map(n => n + ' ⧩')].join(', ')], [L('Filas', 'Rows'), P.rows.map(k => dim(k)[1]).join(' › ')], [L('Columnas', 'Columns'), P.cols.map(k => dim(k)[1]).join(' › ') + (P.cmp ? ` (${L('comparando periodos', 'comparing periods')})` : '')], [L('Valores', 'Values'), V.map(valName).join(', ')], [L('Orden / Top', 'Sort / Top'), `${P.sort ? `${P.sort.by === 'label' ? L('Etiqueta', 'Label') : valName(V[P.sort.i])} ${P.sort.dir === 'asc' ? '↑' : '↓'}` : L('natural', 'natural')}${P.top ? ` · ${P.top}${P.rest ? ' + ' + L('Resto', 'Rest') : ''}` : ''}`]];
    const allShow = V.length && V.every(v => (v.show || 'val') === (V[0].show || 'val')) ? V[0].show || 'val' : '';
    const pcols = P.cols.filter(k => dgran(k)), ck = X.cmp ? X.cmp.keys : [];
    const cmpCtl = pcols.length ? `<label class="row"><input type="checkbox" data-kitf="cmpOn" ${P.cmp ? 'checked' : ''}> ${L('Comparar periodos', 'Compare periods')}</label>${P.cmp ? `${pcols.length > 1 ? `<select class="cell" style="width:auto" data-kitf="cmpK">${pcols.map(k => `<option value="${esc(k)}" ${P.cmp.k === k ? 'selected' : ''}>${esc(dim(k)[1])}</option>`).join('')}</select>` : ''}
        <select class="cell" style="width:auto" data-kitf="cmpA" title="${esc(L('Periodo actual', 'Current period'))}"><option value="">${L('el último', 'the latest')}${X.cmp && X.cmp.a != null ? ` (${esc(lab(P.cmp.k, X.cmp.a))})` : ''}</option>${ck.map(v => `<option value="${esc(v)}" ${P.cmp.a === v ? 'selected' : ''}>${esc(lab(P.cmp.k, v))}</option>`).join('')}</select>
        <span class="tag">${L('frente a', 'vs')}</span><select class="cell" style="width:auto" data-kitf="cmpB" title="${esc(L('Periodo con el que se compara', 'Period to compare with'))}"><option value="">${L('el anterior', 'the previous one')}${X.cmp && X.cmp.b != null && !P.cmp.b ? ` (${esc(lab(P.cmp.k, X.cmp.b))})` : ''}</option>${ck.map(v => `<option value="${esc(v)}" ${P.cmp.b === v ? 'selected' : ''}>${esc(lab(P.cmp.k, v))}</option>`).join('')}</select>${P.cols.length > 1 ? `<span class="tag">${L('(las demás columnas no se usan al comparar)', '(the other columns are not used when comparing)')}</span>` : ''}` : ''}` : '';
    return `<div class="kit-scope"><div class="card"><div class="ehead"><h2>${L('Análisis', 'Analysis')}</h2>
        ${srcs.length > 1 ? `<label class="row tag">${L('Datos', 'Data')} <select class="cell" style="width:auto;max-width:260px" data-kitf="src">${srcs.map(s => `<option value="${esc(s.id)}" ${s.id === P.src ? 'selected' : ''}>${esc(s.label)}</option>`).join('')}</select></label>` : ''}
        <span class="muted">${X.data.length} ${L('de', 'of')} ${all.length}</span><span class="sp"></span>
        <label class="row tag">${L('Vista', 'View')} <select class="cell" style="width:auto;max-width:220px" data-kitf="view"><option value="">${L('— vista sin guardar —', '— unsaved view —')}</option>${views.map(v => `<option value="${v.id}" ${v.id === u.pvViewId ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}</select></label>
        ${modified ? `<span class="badge manual">${L('modificada', 'modified')}</span>` : ''}
        <button data-kit="pvSave">${L('Guardar vista', 'Save view')}</button><button data-kit="pvSaveAs">${L('Guardar como…', 'Save as…')}</button>
        <button data-kit="pvPin" class="${pinned ? '' : 'primary'}" title="${esc(L('Llevar este cuadro al Panel (se guarda como vista si aún no lo está)', 'Put this table on the Dashboard (it is saved as a view if it is not yet)'))}">${pinned ? L('★ En el Panel', '★ On the Dashboard') : L('☆ Al Panel', '☆ To Dashboard')}</button>
        ${A.targets ? `<select class="cell" style="width:auto;max-width:220px" data-kitf="pvSend" title="${esc(L('Llevar este cuadro a una pestaña de informe (se guarda como vista si aún no lo está)', 'Put this table on a report tab (it is saved as a view if it is not yet)'))}"><option value="">${L('→ Enviar a pestaña…', '→ Send to tab…')}</option>${A.targets().map(x => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('')}</select>` : ''}
        ${cur ? `<button data-kit="pvRen">${L('Renombrar', 'Rename')}</button><button class="danger" data-kit="pvDelV">${L('Eliminar', 'Delete')}</button>` : ''}
        <button data-kit="pvReset">${L('Restablecer', 'Reset')}</button></div>
      ${aiBar}<div class="pvcfg"><div class="pvbar" data-kit="pvToggle"><span class="pvcaret">${u.pvColl ? '▸' : '▾'}</span><b>${L('Campos, filtros y valores', 'Fields, filters and values')}</b>
        ${u.pvColl ? `<span class="pvsum">${sum.filter(([, v]) => v).map(([l, v]) => `<span><span class="muted">${l}:</span> ${esc(v)}</span>`).join('')}</span>` : `<span class="tag">${L('pulsa para plegar', 'click to collapse')}</span>`}</div>
      ${u.pvColl ? '' : `<p class="tag pvhelp">${L('Arrastra campos a Filas, Columnas o Filtros y medidas a Valores. Con ▾ en cada campo filtras sus elementos (lista, texto o importe), agrupas fechas por mes, trimestre, año o acumulado del año y eliges el rango de meses; en cada valor, «Mostrar como» da % del total, variación con el periodo anterior o con el año anterior, acumulado o ranking. «Comparar periodos» pone Actual | Anterior | Diferencia | % y «+ Campo calculado» crea medidas con fórmula (p. ej. res / rev).', 'Drag fields to Rows, Columns or Filters and measures to Values. Use ▾ on each field to filter its items (list, text or amount), group dates by month, quarter, year or year-to-date and choose the month range; on each value, “Show as” gives % of total, change from the previous period or last year, running total or rank. “Compare periods” adds Current | Previous | Difference | % and “+ Calculated field” creates measures with a formula (e.g. res / rev).')}</p>
        <div class="pvwrap"><div class="pvfields" data-zone="list"><div class="pvzh">${L('Campos', 'Fields')} <span class="tag">${L('(arrástralos; suéltalos aquí para quitarlos)', '(drag them; drop here to remove)')}</span></div>
          <div class="pvlist">${dimsOf().map(d => chip('d:' + d[0], d[1], used.has(d[0]), dgran(d[0]) ? '◷ ' : '')).join('')}</div>
          <div class="pvzh" style="margin-top:8px">${L('Medidas', 'Measures')}</div>
          <div class="pvlist">${measOf().map(m => chip('m:' + m[0], m[1], V.some(v => v.m === m[0]), m[3] && m[3].kc ? 'ƒ ' : '∑ ')).join('')}</div>
          <button class="ghost pvcfbtn" data-kit="pvCalc">＋ ${L('Campo calculado', 'Calculated field')}${cfList().length ? ` (${cfList().length})` : ''}</button></div>
        <div class="pvzones">${zn('fz', L('Filtros', 'Filters'), L('Arrastra aquí para filtrar', 'Drag here to filter'))}${zn('cols', L('Columnas', 'Columns'), L('Arrastra aquí campos para las columnas', 'Drag fields here for the columns'))}${zn('rows', L('Filas', 'Rows'), L('Arrastra aquí campos para las filas', 'Drag fields here for the rows'))}${zn('vals', L('Valores', 'Values'), L('Arrastra aquí medidas', 'Drag measures here'))}</div></div>${fp}`}</div>
      <div class="pvctl"><input class="cell" style="width:220px" placeholder="${esc(L('Buscar', 'Search'))}" data-kitq="1" value="${esc(P.q)}">
        ${R.length ? `<label>${L('Ordenar', 'Sort')} <select class="cell" style="width:auto" data-kitf="sort"><option value="" ${!P.sort ? 'selected' : ''}>${L('— natural —', '— natural —')}</option><option value="label" ${P.sort && P.sort.by === 'label' ? 'selected' : ''}>${L('Etiqueta', 'Label')}</option>${V.map((v, i) => `<option value="val:${i}" ${P.sort && P.sort.by === 'val' && P.sort.i === i ? 'selected' : ''}>${esc(valName(v))}</option>`).join('')}</select></label>
        <select class="cell" style="width:auto" data-kitf="sortdir" aria-label="${esc(L('Dirección', 'Direction'))}" ${P.sort ? '' : 'disabled'}><option value="asc" ${!P.sort || P.sort.dir === 'asc' ? 'selected' : ''}>↑ ${L('asc', 'asc')}</option><option value="desc" ${P.sort && P.sort.dir === 'desc' ? 'selected' : ''}>↓ ${L('desc', 'desc')}</option></select>
        <label>${L('Top', 'Top')} <input class="cell" type="number" min="0" max="1000" step="1" style="width:72px" data-kitf="top" value="${P.top}"></label>${P.top ? `<label class="row"><input type="checkbox" data-kitf="rest" ${P.rest ? 'checked' : ''}> ${L('Resto', 'Rest')}</label>` : ''}` : ''}
        ${V.length ? `<label>${L('Mostrar', 'Show')} <select class="cell" style="width:auto" data-kitf="show">${allShow ? '' : `<option value="" selected>${L('— varios —', '— mixed —')}</option>`}${SHL.map(([k, l]) => `<option value="${k}" ${allShow === k ? 'selected' : ''}>${esc(k === 'val' ? L('Valores', 'Values') : l)}</option>`).join('')}</select></label>` : ''}
        ${cmpCtl}
        <label class="row"><input type="checkbox" data-kitf="sub" ${P.sub ? 'checked' : ''}> ${L('subtotales', 'subtotals')}</label>${R.length > 1 ? `<span class="row pvfoldc"><button data-kit="pvFoldAll" data-v="0" title="${esc(L('Plegar todos los grupos: solo se ven los subtotales', 'Collapse every group: only subtotals are shown'))}">▸ ${L('Plegar todo', 'Collapse all')}</button><button data-kit="pvFoldAll" data-v="" ${P.fold ? '' : 'disabled'}>▾ ${L('Desplegar todo', 'Expand all')}</button>${R.length > 2 ? `<select class="cell" style="width:auto" data-kitf="foldLv" title="${esc(L('Mostrar hasta el nivel', 'Show down to level'))}"><option value="">${L('Todos los niveles', 'All levels')}</option>${R.slice(0, -1).map((k, i) => `<option value="${i + 1}" ${P.fold && P.fold.d === i + 1 && !P.fold.o.length ? 'selected' : ''}>${L('Hasta', 'Down to')} ${esc(dim(k)[1])}</option>`).join('')}</select>` : ''}</span>` : ''}<label class="row"><input type="checkbox" data-kitf="heat" ${P.heat ? 'checked' : ''}> ${L('mapa de calor', 'heat map')}</label>${V.length ? `<button data-kit="pvRules" class="${P.rules.length ? 'pvrules-on' : ''}" title="${esc(L('Colorear las cifras que cumplen una condición (p. ej. rojo si la variación es menor que −10 %)', 'Colour the figures that meet a condition (e.g. red if the change is below −10 %)'))}">🎨 ${L('Colores', 'Colours')}${P.rules.length ? ` (${P.rules.length})` : ''}</button>` : ''}
        <span class="sp" style="flex:1"></span><button data-kit="pvSwap">${L('⇄ Filas / columnas', '⇄ Rows / columns')}</button><button data-kit="pvXls">${L('Exportar vista a Excel', 'Export view to Excel')}</button></div></div>
      ${G.truncated ? `<div class="alert">${L(`Hay ${G.truncated} columnas; se muestran las 300 primeras.`, `There are ${G.truncated} columns; the first 300 are shown.`)}</div>` : ''}
      ${V.length ? `<div class="tw tall"><table class="pvt"><thead>${headHTML(P, G)}</thead><tbody>${body || `<tr><td colspan="99" class="empty">${L('Sin datos con estos filtros.', 'No data with these filters.')}</td></tr>`}</tbody>${foot}</table></div>` : `<div class="card empty">${L('Arrastra al menos una medida a Valores.', 'Drag at least one measure to Values.')}</div>`}</div>`;
  };
  function pvMove(src, zn, idx){
    const P = cfg();
    if (src.startsWith('m:')){ if (zn !== 'vals') return; const m = mea(src.slice(2)); if (!m) return; P.vals.splice(idx ?? P.vals.length, 0, {m:src.slice(2), agg:m[3] === 'f4' ? 'avg' : 'sum'}); return done(); }
    let item;
    if (src.startsWith('d:')) item = src.slice(2);
    else { const [, z, i] = src.split(':'), a = zone(P, z); item = a[+i];
      if (z === 'vals'){ const sorted=P.sort&&P.sort.by==='val'?P.vals[P.sort.i]?.m:null;a.splice(+i, 1); if (zn === 'vals'){ if (idx != null && idx > +i) idx--; P.vals.splice(idx ?? P.vals.length, 0, item); }if(sorted){const si=P.vals.findIndex(v=>v.m===sorted);if(si<0)P.sort=null;else P.sort.i=si;} return done(); }
      if (zn === z && idx != null && idx > +i) idx--; }
    if (zn === 'vals' || item == null) return;
    const prevSel = getSel(P, item);
    ['rows', 'cols', 'fz'].forEach(z => { const a = zone(P, z), k = a.indexOf(item); if (k >= 0) a.splice(k, 1); });
    if (zn !== 'list'){ const a = zone(P, zn); a.splice(Math.min(idx ?? a.length, a.length), 0, item); }
    // la selección de elementos va con el campo aunque cambie de zona (Filtros ↔ filas/columnas)
    delete P.fsel[item]; if (P.flt[item]) delete P.flt[item].sel;
    if ([...P.rows, ...P.cols, ...P.fz].includes(item)){ if (Array.isArray(prevSel)) setSel(P, item, prevSel); }
    else { delete P.flt[item]; delete P.per[item]; if (U().pvOpen === item) U().pvOpen = null; }
    done();
  }
  function done(){ A.saveUi(); A.render(); }
  // datos de una configuración en forma de tabla (para el panel, la imagen y la presentación)
  function viewTable(P, X){
    X = X || compute(P); const G = grid(P, X), V = P.vals, R = P.rows, nl = Math.max(1, R.length);
    const head = [...(R.length ? R.map(k => dim(k)[1]) : ['']), ...G.cols.flatMap(ct => V.map(v => colHead(G, ct, v, V))), ...(G.withTot ? V.map(v => 'Total' + (V.length > 1 ? ' · ' + valName(v) : '')) : [])];
    const cc = cells => { if (!P.rules.length) return undefined; const a = cells.map(c => ruleHit(P, X, c)); return a.some(Boolean) ? [...Array(nl).fill(null), ...a] : undefined; };
    const rows = G.body.map(r => ({c:[...(R.length ? r.labels : [r.labels[0]]), ...r.cells.map(c => pvFmt(c.v, P, c, X))], cls:r.grp ? 'grp' : '', cc:cc(r.cells)}));
    if (G.foot) rows.push({c:['Total', ...R.slice(1).map(() => ''), ...G.foot.map(c => pvFmt(c.v, P, c, X))], cls:'tot', cc:cc(G.foot)});
    return {head, rows, lead:Math.max(1, R.length)};
  }
  function viewSeries(P){
    if (!P.vals.length || !P.rows.length) return null;
    const cmpOn = !!(P.cmp && P.cols.includes(P.cmp.k)), P1 = Object.assign({}, P, {rows:[P.rows[0]], cols:cmpOn ? [P.cmp.k] : P.cols.slice(0, 1)}), X = compute(P1), allCats=X.rows.map(r=>r[0]), hasRest=allCats.includes(REST), cats=allCats.filter(k=>k!==REST).slice(0,Math.max(0,40-(hasRest?1:0)));if(hasRest)cats.push(REST);
    const sf = (ct, n) => { const f = X.pf(ct, n); if (f === 'pct') return 'pct'; if (f === 'int') return 'num'; const g = mfmt(X.M[n]); return g === 'pct' ? 'pct' : g === 'num' || g === 'f4' ? 'num' : undefined; };
    const series = X.C.length ? X.cols.filter(c => !(cmpOn && c[0][1] === 'p')).slice(0, 8).map(c => ({n:lab(X.C[0], c[0]), fmt:sf(c, 0), v:cats.map(k => X.val([k], c, 0))})) : P1.vals.slice(0, 8).map((v, n) => ({n:valName(v), fmt:sf([], n), v:cats.map(k => X.val([k], [], n))}));
    return {cats:cats.map(k => k === REST ? L('Resto', 'Rest') : lab(P1.rows[0], k)), series};
  }
  K.viewTable = viewTable; K.viewSeries = viewSeries;
  /* ---- detalle de una cifra (doble clic): filas de datos que la forman ---- */
  let dtl = null;
  const fmtM = (m, v) => { if (v == null || v === '' || typeof v === 'number' && !isFinite(v)) return ''; if (typeof v !== 'number') return String(v); if (m && m[0] === 'n') return A.fmtN(v, 0); const g = mfmt(m); return g === 'f4' ? A.fmtN(v, 4) : g === 'pct' ? fmtv(v, 'pct') : g === 'num' ? A.fmtN(v, 2) : A.fmt(v); };
  function detailData(P, X, G, r, ci){
    const row = r === 'f' ? {rp:[], cells:G.foot} : G.body[+r]; if (!row || !row.cells || !row.cells[ci]) return null; const c = row.cells[ci], rp = row.rp || [], ct = c.ct || [], v = P.vals[c.n];
    activeSrc = P.src; const list = X.detail(rp, ct), C = mctx(P.vals.map(x => x.m)), MM = C.MM, bm = C.bids.map(k => MM.get(k)).filter(Boolean);
    const used = [...new Set([...P.rows, ...P.cols, ...P.fz])], dU = used.map(dim).filter(Boolean), dO = dimsOf().filter(d => !used.includes(d[0])).slice(0, Math.max(0, 14 - dU.length));
    // primero los campos del análisis, luego las medidas que forman la cifra y después el resto de campos
    const cols = [...dU.map(d => ({h:d[1], k:d[0]})), ...bm.map(m => ({h:m[1], m, num:true})), ...dO.map(d => ({h:d[1], k:d[0]}))];
    const rows = list.slice(0, 50000).map(o => cols.map(x => { if (!x.num) return lab(x.k, x.k ? dim(x.k)[2](o) : ''); const y = x.m[2](o); return y == null || y === '' || isNaN(+y) ? null : +y; }));
    // el total, sobre todas las filas (aunque la lista se corte en 50.000)
    const tot = cols.map(x => { if (!x.num) return null; let t = 0; for (const o of list){ const y = x.m[2](o); if (y != null && y !== '' && !isNaN(+y)) t += +y; } return t; });
    const a = C.make(); list.forEach(o => C.add(a, C.row(o)));
    const id = X.cmp && ct.length ? String(ct[0])[1] : '', exp = X.cmp ? (id === 'a' && X.cmp.a != null ? X.raw(rp, [X.cmp.a], c.n) : id === 'b' && X.cmp.b != null ? X.raw(rp, [X.cmp.b], c.n) : null) : X.raw(rp, ct, c.n);
    const got = C.ev(v.m, v.agg, a), m0 = mea(v.m), where = [...rp.map((x, i) => x === REST ? L('Resto', 'Rest') : lab(P.rows[i], x)), ...(X.cmp ? ct.map(x => lab('', x)) : ct.map((x, i) => lab(X.C[i], x)))].filter(Boolean);
    return {title:[valName(v), ...where].join(' · ') || L('Total', 'Total'), cols, rows, tot, n:list.length, got, exp, ok:exp == null || got != null && Math.abs(got - exp) < 0.005 + Math.abs(exp) * 1e-9, show:(v.show || 'val') !== 'val' || !!X.cmp && id !== 'a' && id !== 'b', m0, agg:v.agg};
  }
  K.detailData = detailData;
  // filas que cumplen la búsqueda: un solo recorrido (texto de cada fila preparado una vez) que sirve para las 500 visibles y para el total
  function detailFilter(){ const q = norm(dtl.q || ''); if (!q) return dtl.rows;
    if (!dtl.txt) dtl.txt = dtl.rows.map(r => norm(r.map((x, j) => dtl.cols[j].num ? '' : x).join(' ')));
    const out = []; for (let i = 0; i < dtl.rows.length; i++) if (dtl.txt[i].includes(q)) out.push(dtl.rows[i]); return out; }
  function detailRows(){ return detailFilter().slice(0, 500); }
  function detailBody(){ const f = detailFilter(), shown = f.slice(0, 500), tot = dtl.q ? dtl.cols.map((x, i) => x.num ? f.reduce((s, r) => s + (r[i] || 0), 0) : null) : dtl.tot;
    return `${shown.map(r => `<tr>${r.map((x, i) => `<td class="${dtl.cols[i].num ? 'num' : ''}">${esc(dtl.cols[i].num ? fmtM(dtl.cols[i].m, x) : x)}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="99" class="empty">${L('Sin filas', 'No rows')}</td></tr>`}
      <tr class="tot">${dtl.cols.map((x, i) => `<td class="${x.num ? 'num' : ''}">${i === 0 ? L('Total', 'Total') : x.num ? esc(fmtM(x.m, tot[i])) : ''}</td>`).join('')}</tr>`; }
  function pvDetail(r, ci){
    if (!lastPv) return; const D = detailData(lastPv.P, lastPv.X, lastPv.G, r, ci); if (!D) return; dtl = Object.assign(D, {q:''});
    const chk = D.exp == null ? '' : `<span class="tag">${L('Valor de la celda', 'Cell value')}: <b>${esc(fmtM(D.m0, D.exp))}</b> · ${L('total del detalle', 'detail total')} (${esc((PV_AGG().find(a => a[0] === D.agg) || [0, ''])[1]).toLowerCase()}): <b>${esc(fmtM(D.m0, D.got))}</b> ${D.ok ? '✓' : '⚠'}</span>`;
    const m = kitModal(`<div class="mhead"><h2>${L('Detalle', 'Detail')} · ${esc(D.title)}</h2><span class="sp"></span><button data-kit="dtXls">${L('Exportar a Excel', 'Export to Excel')}</button><button data-kit="dtClose">${L('Cerrar', 'Close')}</button></div>
      <div class="row" style="flex-wrap:wrap;gap:8px 14px;margin-bottom:8px"><input class="cell" data-dtq="1" placeholder="${esc(L('Buscar en el detalle…', 'Search the detail…'))}" style="width:240px"><span class="tag">${D.n} ${L('filas', 'rows')}${D.n > D.rows.length ? ' · ' + L(`se muestran 500; el total incluye todas; la búsqueda y Excel, las ${D.rows.length.toLocaleString('es-ES')} primeras`, `500 shown; the total includes all; search and Excel use the first ${D.rows.length.toLocaleString('en-GB')}`) : D.n > 500 ? ' · ' + L('se muestran 500; el total y Excel incluyen todas', '500 shown; the total and Excel include all') : ''}</span>${chk}</div>
      ${D.show ? `<p class="tag" style="margin:0 0 8px">${L('La celda muestra un valor calculado («Mostrar como» o comparación); el detalle suma el valor base de sus filas.', 'The cell shows a derived value (“Show as” or comparison); the detail adds up the base value of its rows.')}</p>` : ''}
      <div class="tw kdt-tw"><table class="dtbl kdt"><thead><tr>${D.cols.map(x => `<th class="${x.num ? 'num' : ''}">${esc(x.h)}</th>`).join('')}</tr></thead><tbody>${detailBody()}</tbody></table></div>`);
    m.querySelector('.kit-modal').classList.add('kdt-modal');
    let dq = 0; m.oninput = ev => { const t = ev.target; if (!t.matches || !t.matches('[data-dtq]') || !dtl) return; clearTimeout(dq); dq = setTimeout(() => { if (!dtl) return; dtl.q = t.value; const tb = m.querySelector('.kdt tbody'); if (tb) tb.innerHTML = detailBody(); }, dtl.rows.length > 3000 ? 180 : 60); };
    const q = m.querySelector('[data-dtq]'); if (q) q.focus();
  }
  function detailXls(){ if (!dtl) return; const rows = [[`${L('Detalle', 'Detail')} · ${dtl.title}${dtl.n > dtl.rows.length ? ' · ' + L(`${dtl.rows.length} de ${dtl.n} filas; el total es de todas`, `${dtl.rows.length} of ${dtl.n} rows; the total covers all`) : ''}`], dtl.cols.map(x => x.h), ...dtl.rows.map(r => r.map((x, i) => dtl.cols[i].num ? (x == null ? '' : mfmt(dtl.cols[i].m) === 'pct' ? {v:x, pct:true} : x) : x)), dtl.cols.map((x, i) => i === 0 ? L('Total', 'Total') : x.num ? dtl.tot[i] : '')];
    A.download(`${slug()}_detalle_${new Date().toISOString().slice(0, 10)}.xlsx`, xlsx(L('Detalle', 'Detail'), rows)); }
  /* ---- ventana de colores por umbral ---- */
  const ROPL = () => [['gt', L('mayor que', 'greater than')], ['lt', L('menor que', 'less than')], ['between', L('entre', 'between')], ['neg', L('negativo', 'negative')], ['pos', L('positivo', 'positive')]];
  const RCOLL = () => [['g', L('Verde', 'Green')], ['a', L('Ámbar', 'Amber')], ['r', L('Rojo', 'Red')]];
  function rulesModal(){
    const P = cfg(), opt = (list, cur) => list.map(([v, l]) => `<option value="${esc(v)}" ${String(cur ?? '') === v ? 'selected' : ''}>${esc(l)}</option>`).join(''), ms = [['', L('Todas las medidas', 'All measures')], ...P.vals.map(v => [P.vals.filter(x => x.m === v.m).length > 1 ? v.m + '|' + (v.show || 'val') : v.m, valName(v)])];
    const row = (r, i) => `<tr data-ri="${i}"><td><select class="cell" data-kr="m">${opt(ms, r.s ? r.m + '|' + r.s : r.m)}</select></td><td><select class="cell" data-kr="op">${opt(ROPL(), r.op)}</select></td>
      <td>${r.op === 'neg' || r.op === 'pos' ? '' : `<input class="cell" data-kr="a" style="width:100px" value="${r.a == null ? '' : r.a}" placeholder="0">${r.op === 'between' ? ` ${L('y', 'and')} <input class="cell" data-kr="b" style="width:100px" value="${r.b == null ? '' : r.b}" placeholder="0">` : ''}`}</td>
      <td><select class="cell" data-kr="c">${opt(RCOLL(), r.c)}</select> <i class="krsw" style="background:${RCLR[r.c].bg};border-color:${RCLR[r.c].fg}"></i></td><td><button class="ghost danger" data-kit="rDel" data-i="${i}">✕</button></td></tr>`;
    const m = kitModal(`<div class="mhead"><h2>${L('Colores por umbral', 'Threshold colours')}</h2><span class="sp"></span><button data-kit="rClose">${L('Cerrar', 'Close')}</button></div>
      <p class="sub">${L('Colorea las cifras que cumplen una condición; se ve en la tabla, en el Panel, en Excel, PowerPoint y las imágenes. Los porcentajes se escriben como se ven (−10 = −10 %). Si varias reglas se cumplen, manda la primera; en el resto de celdas sigue el mapa de calor.', 'Colour the figures that meet a condition; it shows in the table, the Dashboard, Excel, PowerPoint and images. Write percentages as shown (−10 = −10 %). If several rules match, the first one wins; the other cells keep the heat map.')}</p>
      ${P.vals.length ? `<table class="kcf-t krules"><tbody>${P.rules.map(row).join('') || `<tr><td class="tag">${L('Sin reglas todavía.', 'No rules yet.')}</td></tr>`}</tbody></table><p style="margin-top:10px"><button data-kit="rAdd" ${P.rules.length >= 12 ? 'disabled' : ''}>＋ ${L('Regla', 'Rule')}</button> <button data-kit="rEx">${L('Ejemplo: rojo si < −10 %, verde si > 10 %', 'Example: red if < −10 %, green if > 10 %')}</button></p>` : `<p class="tag">${L('Añade primero un valor al análisis.', 'Add a value to the analysis first.')}</p>`}`);
    m.onchange = ev => { const t = ev.target; if (!t.dataset || !t.dataset.kr) return; ev.stopPropagation(); rulesRead(m); done(); rulesModal(); };
  }
  function rulesRead(m){ const P = cfg(); P.rules = [...m.querySelectorAll('tr[data-ri]')].map(tr => { const g = k => { const e = tr.querySelector(`[data-kr="${k}"]`); return e ? e.value : ''; }; const op = g('op'), [mm, ss] = g('m').split('|'); return {m:mm, s:ss, op, a:numIn(g('a')) ?? (op === 'neg' || op === 'pos' ? undefined : null), b:numIn(g('b')), c:g('c')}; }); return P; }
  // ventana de campos calculados
  const cfPretty = (f, ms) => String(f || '').replace(/\[([^\]]+)\]|[A-Za-z_]\w*/g, (t, b) => { const id = b != null ? b.trim() : t, m = ms.find(x => x[0] === id); return m ? `[${m[1]}]` : t; });
  function cfNormalize(text, self){
    const ms = measOf().filter(m => m[0] !== self), byLab = new Map(ms.map(m => [norm(m[1]), m[0]])), list = cfList(), reach = (id, seen = new Set()) => { if (id === self) return true; if (seen.has(id)) return false; seen.add(id); const c = list.find(x => x.id === id); return !!c && cfParse(c.f).refs.some(r => reach(r, seen)); };
    let T; try { T = cfTok(text); } catch(e){ return {err:e.message}; }
    const out = [];
    for (const t of T){ if (t.t !== 'r'){ out.push(t.t === 'n' ? String(t.v) : t.v); continue; }
      const id = ms.some(m => m[0] === t.k) ? t.k : byLab.get(norm(t.k)); if (!id) return {err:L(`No reconozco la medida «${t.k}». Pulsa una de la lista para insertarla.`, `Unknown measure “${t.k}”. Click one in the list to insert it.`)};
      if (reach(id)) return {err:L(`«${t.k}» depende de este mismo campo.`, `“${t.k}” depends on this same field.`)};
      out.push(/^[A-Za-z_]\w*$/.test(id) ? id : `[${id}]`); }
    const f = out.join(' ').replace(/\( /g, '(').replace(/ \)/g, ')'), p = cfParse(f); return p.ok ? {f} : {err:p.err}; }
  function kitModal(html){ let m = document.getElementById('kitModal'); if (!m){ m = document.createElement('div'); m.id = 'kitModal'; m.className = 'kit-back'; document.body.appendChild(m); m.addEventListener('click', onClick, true); m.addEventListener('mousedown', ev => { if (ev.target === m) m.remove(); }); }
    m.innerHTML = `<div class="kit-modal kit-scope">${html}</div>`; return m; }
  function cfModal(){
    const u = U(), list = cfList(), ms = measOf(), c = list.find(x => x.id === u.cfEdit) || null, base = ms.filter(m => !c || m[0] !== c.id), fmtO = [['', L('Importe', 'Amount')], ['num', L('Número', 'Number')], ['pct', '%']];
    kitModal(`<div class="mhead"><h2>${L('Campos calculados', 'Calculated fields')}</h2><span class="sp"></span><button data-kit="cfClose">${L('Cerrar', 'Close')}</button></div>
      <p class="sub">${L('Una medida nueva con una fórmula sobre otras medidas (+ − × ÷, paréntesis y números), calculada sobre los totales de cada celda, no fila a fila. Ejemplos: [Resultado] / [Venta] con formato %, [Cobros] − [Pagos]. Se guardan en el modelo y sirven en todas las vistas.', 'A new measure with a formula on other measures (+ − × ÷, parentheses and numbers), calculated on each cell totals, not row by row. Examples: [Profit] / [Revenue] as %, [Collections] − [Payments]. They are saved in the model and work in every view.')}</p>
      <div class="kcf-form"><label>${L('Nombre', 'Name')} <input class="cell" data-cf="name" value="${esc(c ? c.name : '')}" placeholder="${esc(L('Margen', 'Margin'))}"></label>
        <label class="kcf-f">${L('Fórmula', 'Formula')} <input class="cell" data-cf="f" value="${esc(c ? cfPretty(c.f, ms) : '')}" placeholder="[${esc((base[0] || [0, 'A'])[1])}] / [${esc((base[1] || base[0] || [0, 'B'])[1])}]"></label>
        <label>${L('Formato', 'Format')} <select class="cell" data-cf="fmt">${fmtO.map(([v, l]) => `<option value="${v}" ${(c ? c.fmt || '' : '') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <button class="primary" data-kit="cfSave">${c ? L('Guardar cambios', 'Save changes') : L('Crear', 'Create')}</button>${c ? `<button data-kit="cfNew">${L('Nuevo', 'New')}</button>` : ''}</div>
      <div class="alert kcf-err" hidden></div>
      <div class="pvzh" style="margin-top:10px">${L('Medidas (pulsa para insertarla en la fórmula)', 'Measures (click to insert into the formula)')}</div>
      <div class="pvlist">${base.map(m => `<button class="pvchip" data-kit="cfIns" data-v="${esc(m[1])}">${m[3] && m[3].kc ? 'ƒ ' : '∑ '}${esc(m[1])}</button>`).join('')}<button class="pvchip" data-kit="cfIns" data-v="(">(</button><button class="pvchip" data-kit="cfIns" data-v=")">)</button><button class="pvchip" data-kit="cfIns" data-v=" + ">+</button><button class="pvchip" data-kit="cfIns" data-v=" − ">−</button><button class="pvchip" data-kit="cfIns" data-v=" × ">×</button><button class="pvchip" data-kit="cfIns" data-v=" ÷ ">÷</button></div>
      ${list.length ? `<div class="pvzh" style="margin-top:14px">${L('Guardados', 'Saved')}</div><table class="kcf-t"><tbody>${list.map(x => { const ok = ms.some(m => m[0] === x.id);
        return `<tr class="${x.id === u.cfEdit ? 'on' : ''}"><td><b>${esc(x.name)}</b>${ok ? '' : ` <span class="tag">${L('(no disponible con estos datos)', '(not available with this data)')}</span>`}</td><td class="tag">${esc(cfPretty(x.f, ms))}</td><td class="tag">${esc((fmtO.find(o => o[0] === (x.fmt || '')) || fmtO[0])[1])}</td>
          <td style="text-align:right;white-space:nowrap">${ok ? `<button data-kit="cfUse" data-id="${esc(x.id)}">${L('Añadir a Valores', 'Add to Values')}</button>` : ''}<button data-kit="cfEdit" data-id="${esc(x.id)}">${L('Editar', 'Edit')}</button><button class="danger" data-kit="cfDel" data-id="${esc(x.id)}">${L('Eliminar', 'Delete')}</button></td></tr>`; }).join('')}</tbody></table>` : ''}`);
  }
  async function cfAction(a, d){
    const u = U(), m = document.getElementById('kitModal');
    if (a === 'cfClose'){ if (m) m.remove(); delete u.cfEdit; return; }
    if (a === 'cfNew' || a === 'cfEdit'){ u.cfEdit = a === 'cfEdit' ? d.id : null; return cfModal(); }
    if (a === 'cfIns'){ const inp = m && m.querySelector('[data-cf="f"]'); if (!inp) return; const t = /^[()+−×÷ ]+$/.test(d.v) ? d.v : `[${d.v}]`, s = inp.selectionStart ?? inp.value.length, e = inp.selectionEnd ?? s; inp.value = inp.value.slice(0, s) + t + inp.value.slice(e); inp.focus(); inp.setSelectionRange(s + t.length, s + t.length); return; }
    if (a === 'cfUse'){ if (m) m.remove(); delete u.cfEdit; return pvMove('m:' + d.id, 'vals'); }
    if (a === 'cfDel'){ const s = A.store(), c = (s.calc || []).find(x => x.id === d.id); if (!c || !await A.confirm(L(`¿Eliminar el campo calculado «${c.name}»? Las vistas que lo usen dejarán de mostrarlo.`, `Delete calculated field “${c.name}”? Views using it will stop showing it.`))) return;
      s.calc = s.calc.filter(x => x !== c); if (u.cfEdit === c.id) delete u.cfEdit; A.commit(); return cfModal(); }
    if (a === 'cfSave'){ if (!m) return; const name = m.querySelector('[data-cf="name"]').value.trim(), f0 = m.querySelector('[data-cf="f"]').value.replace(/−/g, '-').trim(), fmt = m.querySelector('[data-cf="fmt"]').value, err = t => { const e = m.querySelector('.kcf-err'); e.textContent = t; e.hidden = false; };
      if (!name) return err(L('Pon un nombre al campo.', 'Give the field a name.'));
      const r = cfNormalize(f0, u.cfEdit); if (r.err) return err(r.err);
      const s = A.store(); if (!Array.isArray(s.calc)) s.calc = []; let c = s.calc.find(x => x.id === u.cfEdit), isNew = !c;
      if (!c){ c = {id:'cf_' + uid()}; s.calc.push(c); }
      Object.assign(c, {name, f:r.f}); if (fmt) c.fmt = fmt; else delete c.fmt;
      u.cfEdit = c.id; A.commit(); cfModal(); A.toast(isNew ? L(`Campo «${name}» creado: arrástralo a Valores o pulsa «Añadir a Valores»`, `Field “${name}” created: drag it to Values or click “Add to Values”`) : L(`Campo «${name}» guardado`, `Field “${name}” saved`)); }
  }

  /* ======================= panel ======================= */
  const SHOW = () => [['table', L('Tabla', 'Table')], ['col', L('Columnas', 'Columns')], ['stack', L('Columnas apiladas', 'Stacked columns')], ['bar', L('Barras', 'Bars')], ['line', L('Líneas', 'Lines')], ['area', L('Área', 'Area')], ['pie', L('Circular', 'Pie')]];
  const GAP = 16, clampW = w => Math.max(2, Math.min(12, Math.round(+w || 6)));
  const defH = it => { const d = itemData(it); if (!d) return 200; if (d.kind === 'note') return Math.max(180, Math.min(420, 105 + Math.ceil(String(d.text || '').length / 72) * 20)); if (d.kind === 'kpi') return d.kpi.cols ? 200 : d.kpi.bar != null ? 172 : 156; if (d.kind === 'table') return Math.max(200, Math.min(470, 76 + 31 * (d.rows.length + 1))); return 380; };
  // las tarjetas sin sitio (nuevas o de versiones anteriores) se colocan en filas, debajo de las que ya lo tienen
  function pack(I){
    const has = i => i.x != null && i.y != null && i.h; let y = I.some(has) ? Math.max(...I.filter(has).map(i => i.y + i.h)) + GAP : 0, x = 0, rowH = 0;
    let row = []; const even = () => { const K2 = row.filter(r => r.k === 'kpi'), mh = Math.max(0, ...K2.map(r => r.h)); K2.forEach(r => r.h = mh); row = []; };
    I.forEach(i => { i.w = clampW(i.w || (i.k === 'kpi' ? 3 : 6)); if (has(i)){ if (i.x + i.w > 12) i.x = 12 - i.w; return; } i.h = defH(i);
      if (x + i.w > 12){ even(); x = 0; y += rowH + GAP; rowH = 0; } i.x = x; i.y = y; x += i.w; row.push(i); rowH = Math.max(rowH, i.h); });
    even();
  }
  const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h + GAP - 1 && b.y < a.y + a.h + GAP - 1;
  // tras mover o redimensionar una tarjeta, las que quedan debajo de ella bajan lo justo para no solaparse
  function settle(I, moved){
    const placed = moved ? [moved] : [];
    I.filter(i => i !== moved).sort((a, b) => a.y - b.y || a.x - b.x).forEach(b => { let hit; while ((hit = placed.filter(a => overlap(a, b))).length) b.y = Math.max(...hit.map(a => a.y + a.h)) + GAP; placed.push(b); });
  }
  // recolocar sin huecos: cada tarjeta sube hasta tocar la de encima
  function compact(I){
    const placed = []; I.slice().sort((a, b) => a.y - b.y || a.x - b.x).forEach(b => { const above = placed.filter(a => a.x < b.x + b.w && b.x < a.x + a.w); b.y = above.length ? Math.max(...above.map(a => a.y + a.h)) + GAP : 0; placed.push(b); });
  }
  // el panel por defecto solo se guarda si trae tarjetas (o si se va a escribir en él): así no se queda vacío para siempre
  // cuando se pide antes de que lleguen los datos (carga de la nube, otra pestaña…)
  const items = w => { const s = S(); if (!s.panel.items){ const d = (A.defPanel() || []).map(i => Object.assign({id:uid()}, i)); if (!d.length && !w) return d; s.panel.items = d; } pack(s.panel.items); return s.panel.items; };
  K.lastW = 0;
  K.resetPanel = () => { S().panel.items = null; items(); };
  // contenido de una tarjeta: {title, sub, kind:'kpi'|'table'|'chart', ...}
  function itemData(it){
    if (it.k === 'note') return {title:it.title || L('Comentario','Comment'), text:String(it.text || ''), kind:'note'};
    if (it.k === 'kpi'){ const d = (A.kpis() || []).find(x => x.id === it.ref); return d ? {title:d.label, kind:'kpi', kpi:d} : null; }
    if (it.k === 'tbl'){ const d = (A.tables() || []).find(x => x.id === it.ref); return d ? {title:d.title, sub:d.sub, kind:'table', head:d.head, rows:d.rows, align:d.align, lead:d.lead || 1} : null; }
    if (it.k === 'chart'){ const d = (A.charts() || []).find(x => x.id === it.ref); if (!d) return null;
      return (it.show || d.kind || 'col') === 'table' ? {title:d.title, sub:d.sub, kind:'table', head:['', ...d.series.map(s => s.n)], rows:d.cats.map((c, i) => ({c:[c, ...d.series.map(s => s.v[i] == null ? '' : fmtv(s.v[i], s.fmt))]})), lead:1}
        : {title:d.title, sub:d.sub, kind:'chart', type:it.show || d.kind || 'col', cats:d.cats, series:d.series}; }
    if (it.k === 'view'){ const v = S().views.find(x => x.id === it.ref); if (!v) return null; const P = pvNorm(JSON.parse(JSON.stringify(v.cfg))), sub = srcLabel(P.src);
      if ((it.show || 'table') !== 'table'){ const D = viewSeries(P); if (D) return {title:v.name, sub, kind:'chart', type:it.show, cats:D.cats, series:D.series}; }
      const T = viewTable(P); return {title:v.name, sub, kind:'table', head:T.head, rows:T.rows, lead:T.lead}; }
    return null;
  }
  K.itemsData = list => (list || items()).map(it => { const d = itemData(it); if (!d) return null; const x = {title:it.title || d.title, kind:d.kind};
    if (d.kind === 'table'){ x.head=d.head || []; x.rows=(d.rows || []).slice(0,60).map(r=>r.c || r); if(d.sub)x.sub=d.sub; }
    else if (d.kind === 'chart'){ x.head=['', ...(d.series || []).map(s=>s.n)]; x.rows=(d.cats || []).slice(0,60).map((c,i)=>[c,...(d.series || []).map(s=>s.v[i] == null ? '' : fmtv(s.v[i],s.fmt))]); x.series=(d.series || []).map(s=>({n:s.n,c:s.c,fmt:s.fmt,v:(s.v || []).slice(0,60)})); if(d.sub)x.sub=d.sub; }
    else if (d.kind === 'kpi') x.kpi=d.kpi;
    else if (d.kind === 'note') x.rows=[[d.text || '']];
    return x;
  }).filter(Boolean);
  const canChart = it => it.k === 'chart' || it.k === 'view';
  const tblHTML = d => `<div class="tw kc-tw"><table class="dtbl kc-t"><thead><tr>${d.head.map((h, i) => `<th class="${i >= (d.lead || 1) ? 'num' : ''}">${esc(h)}</th>`).join('')}</tr></thead><tbody>${d.rows.slice(0, 80).map(r => `<tr class="${r.cls || ''}">${r.c.map((c, i) => { const rc = r.cc && r.cc[i] && RCLR[r.cc[i]]; return `<td class="${i >= (d.lead || 1) || (d.align && d.align[i] === 'r') ? 'num' : ''}"${rc ? ` style="background:${rc.css};color:var(${rc.v},${rc.fg});font-weight:600"` : ''}>${typeof c === 'number' ? A.fmt(c) : esc(c)}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>${d.rows.length > 80 ? `<p class="tag">${L(`Se muestran 80 de ${d.rows.length} filas.`, `Showing 80 of ${d.rows.length} rows.`)}</p>` : ''}`;
  const kpiHTML = k => `<div class="kc-kpi"><div class="v ${k.tone || ''}">${esc(fmtv(k.value, k.fmt))}</div>${k.sub ? `<div class="s">${esc(k.sub)}</div>` : ''}
    ${k.cols ? `<div class="kc-cols">${k.cols.map(c => `<div><div class="l">${esc(c.l)}</div><div class="cv">${esc(fmtv(c.v, c.fmt || k.fmt))}</div></div>`).join('')}</div>` : ''}
    ${k.bar != null ? `<div class="kc-bar"><i style="width:${Math.max(0, Math.min(100, k.bar * 100))}%"></i></div>` : ''}${k.foot ? `<div class="s">${esc(k.foot)}</div>` : ''}</div>`;
  K.panelView = () => {
    const I = items(), tr = !!S().panel.transp, W = K.lastW || Math.max(600, (A.root.clientWidth || 1200) - 40), colPx = w => (W + GAP) * w / 12 - GAP;
    const card = it => { const d = itemData(it); if (!d) return '';
      const body = d.kind === 'note' ? `<textarea class="kc-ntext" data-kedit="text" data-kid="${it.id}" aria-label="${esc(L('Texto del comentario','Comment text'))}">${esc(d.text)}</textarea>` : d.kind === 'kpi' ? kpiHTML(d.kpi) : d.kind === 'table' ? tblHTML(d) : chartSVG(d, {w:Math.max(260, colPx(it.w) - 24), h:Math.max(140, it.h - 76), screen:true}).svg;
      return `<div class="kc ${d.kind === 'kpi' ? 'kc-k' : ''} kc-${d.kind}" data-kid="${it.id}" style="left:calc((100% + ${GAP}px) * ${it.x} / 12);width:calc((100% + ${GAP}px) * ${it.w} / 12 - ${GAP}px);top:${it.y}px;height:${it.h}px">
        <div class="kc-h" data-kmove="${it.id}" title="${esc(L('Arrastra para mover la tarjeta: al soltarla se alinea con las demás', 'Drag to move the card: it aligns with the others when dropped'))}"><span class="kc-grip">⋮⋮</span><div class="kc-ti">${d.kind === 'note' ? `<input class="kc-note-title" data-kedit="title" data-kid="${it.id}" aria-label="${esc(L('Título del comentario','Comment title'))}" value="${esc(it.title || d.title)}">` : `<b>${esc(it.title || d.title)}</b>`}${d.sub ? `<span>${esc(d.sub)}</span>` : ''}</div>
          <div class="kc-tools">${canChart(it) ? `<select class="cell" data-kitf="show" data-kid="${it.id}" title="${esc(L('Tipo de gráfico', 'Chart type'))}">${SHOW().map(([k, l]) => `<option value="${k}" ${(it.show || (it.k === 'view' ? 'table' : 'col')) === k ? 'selected' : ''}>${l}</option>`).join('')}</select>` : ''}
            <button class="ghost kc-wbtn" data-kit="pW" data-kid="${it.id}" title="${esc(it.w >= 12 ? (it.rs ? L('Volver al tamaño anterior', 'Back to the previous size') : L('Media anchura', 'Half width')) : L('Ancho completo', 'Full width'))}">${it.w >= 12 ? '▣' : '◧'}</button>
            <button class="ghost" data-kit="pCopy" data-kid="${it.id}" title="${esc(L('Copiar como imagen', 'Copy as image'))}">⧉</button><button class="ghost" data-kit="pPng" data-kid="${it.id}" title="PNG">⤓</button>
            <button class="ghost" data-kit="pRen" data-kid="${it.id}" title="${esc(L('Cambiar el título', 'Change the title'))}">✎</button><button class="ghost danger" data-kit="pDel" data-kid="${it.id}" title="${esc(L('Quitar del panel', 'Remove from the dashboard'))}">✕</button></div></div>
        <div class="kc-b">${body}</div>
        <div class="kc-rs" data-kres="w" data-kid="${it.id}" title="${esc(L('Arrastra para cambiar el ancho', 'Drag to change the width'))}"></div><div class="kc-rb" data-kres="h" data-kid="${it.id}" title="${esc(L('Arrastra para cambiar el alto', 'Drag to change the height'))}"></div><div class="kc-rc" data-kres="wh" data-kid="${it.id}" title="${esc(L('Arrastra para cambiar el tamaño', 'Drag to resize'))}"></div></div>`; };
    const H = I.length ? Math.max(...I.map(i => i.y + i.h)) + 24 : 0;
    requestAnimationFrame(() => { const el = A.root.querySelector('.kfree'); if (el && el.clientWidth && Math.abs(el.clientWidth - K.lastW) > 30){ K.lastW = el.clientWidth; A.render(); } });
    return `<div class="kit-scope"><div class="kpanel-bar"><button class="primary" data-kit="pAdd">${L('+ Añadir al panel', '+ Add to dashboard')}</button>
        <span class="tag">${L('Arrastra las tarjetas por su título a cualquier sitio (se alinean con las demás) y por sus bordes para cambiar el tamaño.', 'Drag cards by their title anywhere (they align with the others) and by their edges to resize them.')}</span><span class="sp" style="flex:1"></span>
        <button data-kit="pNote">${L('+ Comentario', '+ Comment')}</button>${A.aiComments ? `${A.aiBar ? A.aiBar() : ''}<button data-kit="pAi">✨ ${L('Generar comentarios', 'Generate comments')}</button>` : ''}<button data-kit="pCompact" title="${esc(L('Subir las tarjetas para quitar los huecos', 'Move the cards up to remove the gaps'))}">${L('Quitar huecos', 'Remove gaps')}</button>
        <span class="tag">${L('Imágenes', 'Images')}</span><div class="seg"><button data-kit="pTr" data-v="0" class="${tr ? '' : 'on'}">${L('Fondo blanco', 'White')}</button><button data-kit="pTr" data-v="1" class="${tr ? 'on' : ''}">${L('Transparente', 'Transparent')}</button></div>
        <button class="primary kp-go" data-kit="pPres" title="${esc(L('Ver el panel como diapositivas a pantalla completa', 'Show the dashboard as full-screen slides'))}">▶ ${L('Presentar', 'Present')}</button>
        <button data-kit="pPptx">${L('Exportar a PowerPoint', 'Export to PowerPoint')}</button>${A.gas ? `<button data-kit="pSlides">${L('Exportar a Google Slides', 'Export to Google Slides')}</button>` : ''}
        <button data-kit="pReset" title="${esc(L('Volver a las tarjetas propuestas por defecto', 'Back to the default cards'))}">${L('Restablecer', 'Reset')}</button></div>
      ${I.length ? `<div class="kfree" style="height:${H}px">${I.map(card).join('')}</div>` : !Array.isArray(S().panel.items) ? '' : `<div class="card empty">${L('El panel está vacío: pulsa «+ Añadir al panel».', 'The dashboard is empty: click “+ Add to dashboard”.')}</div>`}</div>`;
  };
  function addModal(){
    const I = items(), has = (k, r) => I.some(i => i.k === k && i.ref === r), K2 = A.kpis() || [], T = A.tables() || [], C = A.charts() || [], V = S().views;
    const sec = (title, list) => list.length ? `<h3 style="font-size:13px;margin:12px 0 6px">${title}</h3><div class="kadd">${list.join('')}</div>` : '';
    const opt = (k, r, label, sub) => `<label class="row"><input type="checkbox" data-kadd="${k}" data-ref="${esc(r)}" ${has(k, r) ? 'checked' : ''}> <span><b>${esc(label)}</b>${sub ? ` <span class="tag">${esc(sub)}</span>` : ''}</span></label>`;
    const html = `<div class="mhead"><h2>${L('Añadir al panel', 'Add to dashboard')}</h2><span class="sp"></span><button class="primary" data-kit="pAddOk">${L('Aplicar', 'Apply')}</button><button data-kit="pAddClose">${L('Cancelar', 'Cancel')}</button></div>
      <p class="sub">${L('Marca lo que quieres ver en el panel. Las vistas del análisis se crean en la pestaña Análisis («Guardar vista»).', 'Tick what you want on the dashboard. Analysis views are created in the Analysis tab (“Save view”).')}</p>
      ${sec(L('Indicadores', 'Indicators'), K2.map(k => opt('kpi', k.id, k.label, fmtv(k.value, k.fmt))))}${sec(L('Gráficos', 'Charts'), C.map(c => opt('chart', c.id, c.title, c.sub)))}
      ${sec(L('Cuadros', 'Tables'), T.map(t => opt('tbl', t.id, t.title, t.sub)))}${sec(L('Vistas del análisis', 'Analysis views'), V.map(v => opt('view', v.id, v.name, srcLabel(pvNorm(v.cfg).src))))}`;
    kitModal(html);
  }
  function addApply(){
    const m = document.getElementById('kitModal'); if (!m) return; const I = items(true);
    m.querySelectorAll('[data-kadd]').forEach(cb => { const k = cb.dataset.kadd, r = cb.dataset.ref, i = I.findIndex(x => x.k === k && x.ref === r);
      if (cb.checked && i < 0) I.push({id:uid(), k, ref:r, w:k === 'kpi' ? 3 : 6, show:k === 'view' ? 'table' : undefined});   // sin x/y: items() la pone debajo
      if (!cb.checked && i >= 0) I.splice(i, 1); });
    m.remove(); A.commit();
  }

  /* ======================= gráficos y cuadros en SVG (pantalla, imagen y presentación) ======================= */
  const PAL = ['#1F4E79', '#2E75B6', '#9DC3E6', '#C55A11', '#548235', '#7F6084', '#BF9000', '#5B6676'];
  const INK = '#1F2937', MUT = '#6B7280', GRID = '#E5E7EB', FF = "'Segoe UI', Calibri, Arial, sans-serif";
  const tw = (s, fs) => String(s ?? '').length * fs * 0.56;
  const xe = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;'}[c]));
  const T = (x, y, s, o = {}) => `<text x="${x}" y="${y}" font-size="${o.fs || 12}"${o.b ? ' font-weight="600"' : ''} fill="${o.fill || INK}"${o.a ? ` text-anchor="${o.a}"` : ''}>${xe(s)}</text>`;
  const short = v => { const a = Math.abs(v); return a >= 1e9 ? A.fmtN(v / 1e9, 1) + ' MM' : a >= 1e6 ? A.fmtN(v / 1e6, 1) + ' M' : a >= 1e4 ? A.fmtN(v / 1e3, 0) + ' k' : A.fmtN(v, 0); };
  const nice = v => { if (!v) return 1; const p = Math.pow(10, Math.floor(Math.log10(Math.abs(v)))), m = Math.abs(v) / p; return Math.sign(v) * (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p; };
  // d = {title, sub, type, cats, series}; o = {w, h, screen (sin título dentro), title (con título dentro)}
  function chartSVG(d, o = {}){
    const W = Math.round(o.w || 900), H = Math.round(o.h || 340), withT = !o.screen, type = d.type || 'col', S2 = (d.series || []).filter(s => s.v && s.v.some(v => v != null)), cats = d.cats || [];
    let top = withT ? 44 : 10; const out = [];
    if (withT){ out.push(T(16, 24, d.title, {fs:15, b:1})); if (d.sub) out.push(T(16, 40, d.sub, {fs:11, fill:MUT})); }
    if (S2.length > 1 || type === 'pie'){ let x = 16; const items2 = type === 'pie' ? cats.map((c, i) => [c, PAL[i % PAL.length]]) : S2.map((s, i) => [s.n, s.c || PAL[i % PAL.length]]);
      const lines = [[]]; let lw = 0; items2.forEach(it => { const w = tw(it[0], 11) + 26; if (lw + w > W - 32 && lines[lines.length - 1].length){ lines.push([]); lw = 0; } lines[lines.length - 1].push(it); lw += w; });
      if (type !== 'pie'){ lines.forEach((ln, li) => { x = 16; ln.forEach(([n, c]) => { out.push(`<rect x="${x}" y="${top + li * 18}" width="10" height="10" rx="2" fill="${c}"/>`, T(x + 15, top + li * 18 + 9, n, {fs:11, fill:MUT})); x += tw(n, 11) + 26; }); }); top += lines.length * 18 + 6; } }
    if (!cats.length || !S2.length){ out.push(T(W / 2, H / 2, L('Sin datos', 'No data'), {a:'middle', fill:MUT})); return {W, H, svg:wrap(W, H, out)}; }
    if (type === 'pie'){ const v0 = S2[0].v.map(v => Math.max(0, +v || 0)), tot = v0.reduce((a, b) => a + b, 0) || 1, cx = Math.min(W * 0.36, (H - top) / 2 + 20), cy = top + (H - top) / 2, R = Math.min(cx - 20, (H - top) / 2 - 12), Ri = R * 0.55;
      let a0 = -Math.PI / 2; v0.forEach((v, i) => { if (!v) return; const a1 = a0 + v / tot * Math.PI * 2, la = a1 - a0 > Math.PI ? 1 : 0, p = (r, a) => `${cx + r * Math.cos(a)},${cy + r * Math.sin(a)}`;
        out.push(`<path d="M${p(R, a0)} A${R},${R} 0 ${la} 1 ${p(R, a1)} L${p(Ri, a1)} A${Ri},${Ri} 0 ${la} 0 ${p(Ri, a0)} Z" fill="${PAL[i % PAL.length]}" stroke="#fff" stroke-width="2"><title>${xe(cats[i] + ': ' + A.fmt(v))}</title></path>`); a0 = a1; });
      out.push(T(cx, cy - 2, short(tot), {a:'middle', fs:16, b:1}), T(cx, cy + 15, 'Total', {a:'middle', fs:10, fill:MUT}));
      let ly = top + 6; const lx = cx + R + 30; cats.slice(0, 14).forEach((c, i) => { if (!v0[i]) return; out.push(`<rect x="${lx}" y="${ly}" width="10" height="10" rx="2" fill="${PAL[i % PAL.length]}"/>`, T(lx + 16, ly + 9, `${c} · ${A.fmtN(v0[i] / tot * 100, 1)} %`, {fs:11.5})); ly += 19; });
      return {W, H, svg:wrap(W, H, out)}; }
    const horiz = type === 'bar', stack = type === 'stack';
    const vals = stack ? cats.map((_, i) => { let p = 0, n = 0; S2.forEach(s => { const v = +s.v[i] || 0; if (v > 0) p += v; else n += v; }); return [p, n]; }).flat() : S2.flatMap(s => s.v.filter(v => v != null).map(Number));
    const dmx = Math.max(...vals), dmn = Math.min(...vals), lineFit = (type === 'line') && dmn > 0 && dmn > dmx * 0.4;
    let mx = Math.max(0, dmx), mn = Math.min(0, dmn), tp = mx > 0 ? nice(mx) : 0, bt = mn < 0 ? -nice(-mn) : 0, span = (tp - bt) || 1, step = nice(span / 5);
    if (lineFit){ step = nice(((dmx - dmn) || dmx * 0.1 || 1) / 5); bt = Math.floor(dmn / step) * step; tp = Math.ceil(dmx / step) * step; if (tp === bt) tp = bt + step; span = tp - bt; }
    const pctAxis = S2.length > 0 && S2.every(s => s.fmt === 'pct'), dig = step < 1 ? Math.min(4, Math.ceil(-Math.log10(step) - 1e-9)) : 0, tl = v => pctAxis ? fmtv(v, 'pct') : dig ? A.fmtN(v, dig) : short(v), chartFmt = (s,v) => s.fmt==='pct'?fmtv(v,'pct'):A.fmt(v);
    const ticks = []; for (let v = bt; v <= tp + 1e-9; v += step) ticks.push(Math.round(v * 1e6) / 1e6);
    if (horiz){ const lw = Math.min(W * 0.32, Math.max(60, ...cats.map(c => tw(c, 11.5))) + 10), L0 = 16 + lw, R0 = W - 20, B0 = H - 26, ph = B0 - top, gh = ph / cats.length, bh = Math.max(3, Math.min(22, (gh - 6) / S2.length - 2)), x = v => L0 + (R0 - L0) * (v - bt) / span;
      ticks.forEach(v => out.push(`<line x1="${x(v)}" x2="${x(v)}" y1="${top}" y2="${B0}" stroke="${v === 0 ? '#9CA3AF' : GRID}"/>`, T(x(v), H - 8, tl(v), {a:'middle', fs:10.5, fill:MUT})));
      cats.forEach((c, i) => { out.push(T(L0 - 8, top + gh * i + gh / 2 + 4, c.length > 34 ? c.slice(0, 33) + '…' : c, {a:'end', fs:11.5}));
        S2.forEach((s, j) => { const v = +s.v[i] || 0, x1 = x(Math.min(0, v)), x2 = x(Math.max(0, v)), y = top + gh * i + (gh - S2.length * (bh + 2)) / 2 + j * (bh + 2);
          if (v) out.push(`<rect x="${x1}" y="${y}" width="${Math.max(1, x2 - x1)}" height="${bh}" rx="2" fill="${s.c || PAL[j % PAL.length]}"><title>${xe(`${c} · ${s.n}: ${chartFmt(s,v)}`)}</title></rect>`); }); });
      return {W, H, svg:wrap(W, H, out)}; }
    const L0 = 16 + Math.max(...ticks.map(v => tw(tl(v), 10.5))) + 8, R0 = W - 16, B0 = H - 30, ph = B0 - top, y = v => top + ph * (tp - v) / span, gw = (R0 - L0) / cats.length;
    ticks.forEach(v => out.push(`<line x1="${L0}" x2="${R0}" y1="${y(v)}" y2="${y(v)}" stroke="${v === 0 ? '#9CA3AF' : GRID}"/>`, T(L0 - 6, y(v) + 4, tl(v), {a:'end', fs:10.5, fill:MUT})));
    const every = Math.ceil(cats.length / Math.max(1, Math.floor((R0 - L0) / 64)));
    cats.forEach((c, i) => { if (i % every === 0) out.push(T(L0 + gw * i + gw / 2, H - 10, c.length > 16 ? c.slice(0, 15) + '…' : c, {a:'middle', fs:10.5, fill:MUT})); });
    if (type === 'line' || type === 'area'){ S2.forEach((s, j) => { const col = s.c || PAL[j % PAL.length], pts = cats.map((_, i) => s.v[i] == null ? null : [L0 + gw * i + gw / 2, y(+s.v[i])]).filter(Boolean);
        if (type === 'area' && pts.length > 1) out.push(`<path d="M${pts[0][0]},${y(0)} ${pts.map(p => `L${p[0]},${p[1]}`).join(' ')} L${pts[pts.length - 1][0]},${y(0)} Z" fill="${col}" opacity="${S2.length > 1 ? 0.25 : 0.35}"/>`);
        out.push(`<polyline points="${pts.map(p => p.join(',')).join(' ')}" fill="none" stroke="${col}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>`);
        if (pts.length <= 40) pts.forEach((p, i) => out.push(`<circle cx="${p[0]}" cy="${p[1]}" r="3.2" fill="#fff" stroke="${col}" stroke-width="2"><title>${xe(`${cats[i]} · ${s.n}: ${chartFmt(s,+s.v[i])}`)}</title></circle>`)); }); }
    else { const bw = stack ? Math.max(3, Math.min(46, gw * 0.62)) : Math.max(2, Math.min(34, (gw * 0.78) / S2.length - 2));
      cats.forEach((c, i) => { let pp = 0, nn = 0; const x0 = L0 + gw * i + (gw - (stack ? bw : S2.length * (bw + 2))) / 2;
        S2.forEach((s, j) => { const v = +s.v[i] || 0; if (!v) return; let a, b; if (stack){ if (v >= 0){ a = pp; b = pp + v; pp = b; } else { a = nn + v; b = nn; nn = a; } } else { a = Math.min(0, v); b = Math.max(0, v); }
          const xx = stack ? x0 : x0 + j * (bw + 2), y1 = y(b), y2 = y(a), h = Math.max(1, y2 - y1), r = Math.min(3, bw / 2, h / 2);
          out.push(`<path d="M${xx},${y2} V${y1 + r} q0,-${r} ${r},-${r} H${xx + bw - r} q${r},0 ${r},${r} V${y2} Z" fill="${s.c || PAL[j % PAL.length]}"${stack ? ' stroke="#fff" stroke-width="1"' : ''}><title>${xe(`${c} · ${s.n}: ${A.fmt(v)}`)}</title></path>`); }); }); }
    return {W, H, svg:wrap(W, H, out)};
  }
  const wrap = (W, H, out) => `<svg class="kc-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="${FF}"><rect width="${W}" height="${H}" fill="#fff"/>${out.join('')}</svg>`;
  function tableSVG(d){
    const fs = 12, pad = 10, rh = 24, lead = d.lead || 1, rows = d.rows.slice(0, 60), cols = d.head.length;
    const cw = d.head.map((h, i) => Math.max(tw(h, 11.5) + 2 * pad, ...rows.map(r => tw(typeof r.c[i] === 'number' ? A.fmt(r.c[i]) : r.c[i], fs) + 2 * pad), i < lead ? 70 : 64)).map(w => Math.min(w, 320));
    const W = Math.round(cw.reduce((a, b) => a + b, 0) + 32), top = 50, H = Math.round(top + rh * (rows.length + 1) + 16), out = [T(16, 24, d.title, {fs:15, b:1})];
    if (d.sub) out.push(T(16, 40, d.sub, {fs:11, fill:MUT}));
    let x = 16; out.push(`<rect x="16" y="${top}" width="${W - 32}" height="${rh}" fill="#1F4E79"/>`);
    d.head.forEach((h, i) => { out.push(T(i < lead ? x + pad : x + cw[i] - pad, top + 16, h, {fs:11.5, b:1, fill:'#fff', a:i < lead ? 'start' : 'end'})); x += cw[i]; });
    rows.forEach((r, ri) => { const yy = top + rh * (ri + 1), tot = r.cls === 'tot', grp = r.cls === 'grp';
      out.push(`<rect x="16" y="${yy}" width="${W - 32}" height="${rh}" fill="${tot ? '#DDEBF7' : grp ? '#F2F6FB' : ri % 2 ? '#F9FAFB' : '#fff'}"/><line x1="16" x2="${W - 16}" y1="${yy + rh}" y2="${yy + rh}" stroke="#E5E7EB"/>`);
      let x2 = 16; r.c.forEach((c, i) => { const s = typeof c === 'number' ? A.fmt(c) : String(c ?? ''), rc = r.cc && r.cc[i] && RCLR[r.cc[i]]; if (rc) out.push(`<rect x="${x2}" y="${yy}" width="${cw[i]}" height="${rh}" fill="${rc.bg}"/>`);
        out.push(T(i < lead ? x2 + pad : x2 + cw[i] - pad, yy + 16, s.length > 48 ? s.slice(0, 47) + '…' : s, {fs, b:tot || grp || !!rc, a:i < lead ? 'start' : 'end', fill:rc ? rc.fg : /^-|^−/.test(s) && i >= lead ? '#B42318' : INK})); x2 += cw[i]; }); });
    return {W, H, svg:wrap(W, H, out)};
  }
  function kpiSVG(t, k){
    const W = 420, cols = k.cols || [], H = 150 + (cols.length ? 54 : 0) + (k.bar != null ? 16 : 0) + (k.foot ? 18 : 0), out = [`<rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="10" fill="#fff" stroke="#D6E0EC"/>`, `<rect x="1" y="1" width="6" height="${H - 2}" rx="3" fill="#2E75B6"/>`];
    out.push(T(24, 36, t, {fs:14, fill:MUT, b:1}), T(24, 84, fmtv(k.value, k.fmt), {fs:34, b:1, fill:k.tone === 'neg' ? '#B42318' : k.tone === 'pos' ? '#107C10' : '#0C3B5E'}));
    let y = 108; if (k.sub){ out.push(T(24, y, k.sub.length > 60 ? k.sub.slice(0, 59) + '…' : k.sub, {fs:12, fill:MUT})); y += 22; }
    if (cols.length){ const cw = (W - 48) / cols.length; cols.forEach((c, i) => { out.push(T(24 + cw * i, y + 12, c.l, {fs:11, fill:MUT}), T(24 + cw * i, y + 34, fmtv(c.v, c.fmt || k.fmt), {fs:16, b:1})); }); y += 52; }
    if (k.bar != null){ out.push(`<rect x="24" y="${y}" width="${W - 48}" height="7" rx="3.5" fill="#E5E7EB"/><rect x="24" y="${y}" width="${(W - 48) * Math.max(0, Math.min(1, k.bar))}" height="7" rx="3.5" fill="#2E75B6"/>`); y += 18; }
    if (k.foot) out.push(T(24, y + 8, k.foot.length > 64 ? k.foot.slice(0, 63) + '…' : k.foot, {fs:11, fill:MUT}));
    return {W, H, svg:wrap(W, H, out)};
  }
  // imagen de una tarjeta: SVG completo con su título
  function itemSVG(it, opt = {}){
    const d = itemData(it); if (!d) return null; const t = it.title || d.title;
    if (d.kind === 'note'){ const W = 900, lines = String(d.text || '').split('\n'), max = Math.max(10, Math.floor((W - 48) / (18 * 0.58))), wrapped = lines.flatMap(s => { const a=[]; while(s.length>max){ let k=s.lastIndexOf(' ',max); if(k<max*0.5) k=max; a.push(s.slice(0,k)); s=s.slice(k).replace(/^ /,''); } a.push(s); return a; }), fs = Math.max(10, Math.min(18, Math.floor(620 / Math.max(1, wrapped.length))));
      return {W, H:Math.max(180, 62 + wrapped.length * (fs + 8)), svg:wrap(W, Math.max(180, 62 + wrapped.length * (fs + 8)), [T(24,30,t,{fs:17,b:1}), ...wrapped.map((s,i)=>T(24,60+i*(fs+8),s,{fs}))])}; }
    if (d.kind === 'kpi') return kpiSVG(t, d.kpi);
    if (d.kind === 'table') return tableSVG(Object.assign({}, d, {title:t}));
    const w = Math.max(2, Math.min(12, +it.w || 6)); return chartSVG(Object.assign({}, d, {title:t}), {w:opt.w || (w >= 9 ? 1200 : 760), h:opt.h || (w >= 9 ? 460 : 460)});
  }
  // Diapositiva de una pestaña con las mismas coordenadas de la rejilla editable.
  K.slideSVG = (list, o = {}) => {
    const I = (list || []).slice(); if (!I.every(i => i.x != null && i.y != null && i.h)) pack(I);
    const maxY = Math.max(1, ...I.map(i => (+i.y || 0) + (+i.h || defH(i)))), top = 132, pad = 48, gap = GAP, col = (1280 - pad * 2 - gap * 11) / 12, step = col + gap, scale = Math.min(1, 500 / maxY), x0 = pad;
    const es = s => String(s || '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
    const out = [o.transp ? '' : '<rect width="1280" height="720" fill="#fff"/>', `<text x="48" y="52" font-family="Arial,sans-serif" font-size="30" font-weight="700" fill="#1F2937">${es(o.title)}</text>`, `<text x="48" y="82" font-family="Arial,sans-serif" font-size="16" fill="#6B7280">${es(o.sub)}</text>`];
    I.slice().sort((a,b)=>(+a.y||0)-(+b.y||0)||(+a.x||0)-(+b.x||0)).forEach(it => { const g = itemSVG(it); if (!g) return; const inner = g.svg.replace(/^<svg[^>]*>/,'').replace(/<\/svg>\s*$/,'').replace(o.transp ? /<rect[^>]*fill="#fff"[^>]*\/>/g : /$^/, '');
      const x = x0 + (+it.x||0) * step * scale, y = top + (+it.y||0) * scale, w = ((+it.w||6) * step - gap) * scale, h = (+it.h||defH(it)) * scale;
      out.push(`<svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="0 0 ${g.W} ${g.H}" preserveAspectRatio="xMidYMid meet">${inner}</svg>`); });
    const svg=wrap(1280,720,out); return {W:1280,H:720,svg:o.transp?svg.replace('<rect width="1280" height="720" fill="#fff"/>',''):svg};
  };
  const slideViews = new Map(); let slideSeq = 0;
  K.slideView = o => { if (!(A.slides === true || A.present && A.present(o.tabId) === true)) return ''; slideViews.clear(); const id = 'sv' + (++slideSeq), g = K.slideSVG(o.items || [], o); slideViews.set(id, {o,g});
    return `<div class="kit-scope" style="max-width:1280px;margin:0 auto"><div style="width:100%;aspect-ratio:16/9;background:${o.transp?'transparent':'#fff'};border:1px solid var(--line);overflow:hidden"><svg viewBox="0 0 1280 720" style="display:block;width:100%;height:100%">${g.svg.replace(/^<svg[^>]*>/,'').replace(/<\/svg>\s*$/,'')}</svg></div><div class="kpanel-bar" style="margin-top:10px"><button data-kit="sCopy" data-sv="${id}">${L('Copiar diapositiva','Copy slide')}</button><button data-kit="sPng" data-sv="${id}">PNG</button><button data-kit="sPptx" data-sv="${id}">.pptx</button>${A.gas?`<button data-kit="sSlides" data-sv="${id}">${L('Google Slides','Google Slides')}</button>`:''}</div></div>`;
  };
  K.deckPptx = async list => { const slides=[]; let n=0; for(const o of list||[]){const g=K.slideSVG(o.items||[],o), blob=await png(g,3,!!o.transp), media={rid:'rIdImg'+(++n),name:`deck${n}.png`,bytes:new Uint8Array(await blob.arrayBuffer())};slides.push({xml:pic(0,0,SW,SH,media.rid),media:[media]});}return pptx(slides); };
  K.deckSlides = async (list,name) => {if(!A.gas)throw new Error(L('Google Slides no está disponible.','Google Slides is unavailable.'));const blob=await K.deckPptx(list),b64=await new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(String(r.result).split(',')[1]);r.onerror=rej;r.readAsDataURL(blob);});return A.gas('saveConverted',fileName(name||'presentacion'),b64,blob.type,'slides');};
  async function slideExport(id, mode){ const v=slideViews.get(id); if(!v)return; try{ const blob=await png(v.g,3,!!v.o.transp), name=fileName(v.o.title||'diapositiva');
    if(mode==='copy'){ try{ await navigator.clipboard.write([new ClipboardItem({'image/png':blob})]); A.toast(L('Diapositiva copiada','Slide copied')); } catch(e){ A.download(name+'.png',blob); } return; }
    if(mode==='png'){ A.download(name+'.png',blob); return; }
    const media={rid:'rIdImg1',name:'slide.png',bytes:new Uint8Array(await blob.arrayBuffer())}, deckBlob=pptx([{xml:pic(0,0,SW,SH,'rIdImg1'),media:[media]}]);
    if(mode==='slides'&&A.gas){ const b64=await new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(String(r.result).split(',')[1]);r.onerror=rej;r.readAsDataURL(deckBlob);}); const url=await A.gas('saveConverted',name,b64,deckBlob.type,'slides'); if(await A.confirm(L('Presentación creada. ¿Abrirla?','Presentation created. Open it?'))) window.open(url,'_blank'); return; }
    A.download(name+'.pptx',deckBlob);
  }catch(e){ A.alert(L('No se pudo crear la diapositiva: ','Could not create the slide: ')+(e.message||e)); } }
  function png(g, sc = 3, transp){
    let svg = g.svg; if (transp) svg = svg.replace(/<rect width="[\d.]+" height="[\d.]+" fill="#fff"\/>/, '');
    return new Promise((res, rej) => { const img = new Image();
      img.onload = () => { const cv = document.createElement('canvas'); cv.width = g.W * sc; cv.height = g.H * sc; const c = cv.getContext('2d'); if (!transp){ c.fillStyle = '#fff'; c.fillRect(0, 0, cv.width, cv.height); } c.drawImage(img, 0, 0, cv.width, cv.height); cv.toBlob(b => b ? res(b) : rej(new Error('png')), 'image/png'); };
      img.onerror = () => rej(new Error('svg')); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); });
  }
  const fileName = s => String(s || 'panel').replace(/[^\w.-]+/g, '_').slice(0, 60);
  async function copyItem(it){
    const g = itemSVG(it); if (!g) return;
    try{ const blob = await png(g, 3, !!S().panel.transp);
      try{ await navigator.clipboard.write([new ClipboardItem({'image/png':blob})]); A.toast(L('Imagen copiada: pégala en la presentación o el documento', 'Image copied: paste it into your presentation or document')); }
      catch(e){ A.download(fileName(it.title || (itemData(it) || {}).title) + '.png', blob); A.toast(L('El navegador no deja copiar imágenes aquí: se ha guardado como PNG', 'The browser does not allow copying images here: it was saved as PNG')); } }
    catch(e){ A.alert(L('No se pudo crear la imagen.', 'Could not create the image.')); }
  }
  async function pngItem(it){ const g = itemSVG(it); if (!g) return; try{ A.download(fileName(it.title || (itemData(it) || {}).title) + '.png', await png(g, 3, !!S().panel.transp)); }catch(e){ A.alert(L('No se pudo crear la imagen.', 'Could not create the image.')); } }

  /* ======================= presentación (.pptx sin librerías) ======================= */
  const SW = 13.333, SH = 7.5, EM = v => Math.round(v * 914400), PCN = {navy:'0C3B5E', blue:'2E75B6', ink:'1F2937', muted:'6B7280', line:'D6E0EC', white:'FFFFFF', band:'DDEBF7'};
  const PNS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
  let pId = 2; const nid = () => pId++;
  const solid = c => `<a:solidFill><a:srgbClr val="${c}"/></a:solidFill>`, xf = (x, y, w, h) => `<a:xfrm><a:off x="${EM(x)}" y="${EM(y)}"/><a:ext cx="${Math.max(1, EM(w))}" cy="${Math.max(1, EM(h))}"/></a:xfrm>`;
  const run = (t, o) => `<a:r><a:rPr lang="${A.loc()}" sz="${Math.round((o.size || 12) * 100)}"${o.bold ? ' b="1"' : ''}${o.spc ? ` spc="${o.spc}"` : ''} dirty="0">${solid(o.color || PCN.ink)}<a:latin typeface="Calibri"/><a:cs typeface="Calibri"/></a:rPr><a:t>${xe(t)}</a:t></a:r>`;
  const para = (t, o) => `<a:p><a:pPr algn="${o.align || 'l'}"/>${t === '' ? `<a:endParaRPr lang="${A.loc()}" sz="${Math.round((o.size || 12) * 100)}"/>` : run(t, o)}</a:p>`;
  const box = (x, y, w, h, t, o = {}) => `<p:sp><p:nvSpPr><p:cNvPr id="${nid()}" name="Texto ${pId}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr>${xf(x, y, w, h)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/><a:ln><a:noFill/></a:ln></p:spPr><p:txBody><a:bodyPr wrap="square" lIns="0" tIns="0" rIns="0" bIns="0" anchor="${o.anchor || 't'}"><a:noAutofit/></a:bodyPr><a:lstStyle/>${(Array.isArray(t) ? t : [t]).map(s => para(String(s ?? ''), o)).join('')}</p:txBody></p:sp>`;
  const shape = (x, y, w, h, o = {}) => `<p:sp><p:nvSpPr><p:cNvPr id="${nid()}" name="Forma ${pId}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr>${xf(x, y, w, h)}<a:prstGeom prst="${o.geom || 'rect'}"><a:avLst>${o.adj != null ? `<a:gd name="adj" fmla="val ${o.adj}"/>` : ''}</a:avLst></a:prstGeom>${o.fill ? solid(o.fill) : '<a:noFill/>'}${o.line ? `<a:ln w="9525">${solid(o.line)}</a:ln>` : '<a:ln><a:noFill/></a:ln>'}</p:spPr></p:sp>`;
  const pic = (x, y, w, h, rid) => `<p:pic><p:nvPicPr><p:cNvPr id="${nid()}" name="Imagen ${pId}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr>${xf(x, y, w, h)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`;
  function ptable(x, y, w, d, maxRows){
    const lead = d.lead || 1, n = d.head.length, rows = d.rows.slice(0, maxRows), fs = n <= 6 ? 11 : n <= 9 ? 9.5 : n <= 13 ? 8 : 7, rh = fs >= 9.5 ? 0.3 : 0.25;
    const w0 = Math.min(w * 0.4, Math.max(1.6, w - (n - lead) * 1.25)) / lead, cw = (w - w0 * lead) / Math.max(1, n - lead), widths = d.head.map((_, i) => i < lead ? w0 : cw);
    const ln = (t, c) => c ? `<a:${t} w="6350">${solid(c)}</a:${t}>` : `<a:${t} w="0"><a:noFill/></a:${t}>`;
    const tr = (cells, ri, cls, cc) => `<a:tr h="${EM(rh)}">${cells.map((c, ci) => { const rc = cc && cc[ci] && RCLR[cc[ci]], head = ri === 0, fill = head ? PCN.navy : rc ? rc.bg.slice(1) : cls === 'tot' ? PCN.band : cls === 'grp' ? 'F2F6FB' : null, s = typeof c === 'number' ? A.fmt(c) : String(c ?? '');
      return `<a:tc><a:txBody><a:bodyPr/><a:lstStyle/>${para(s.length > 60 ? s.slice(0, 59) + '…' : s, {size:fs, bold:head || cls === 'tot' || cls === 'grp' || !!rc, color:head ? PCN.white : rc ? rc.fg.slice(1) : PCN.ink, align:ci < lead ? 'l' : 'r'})}</a:txBody><a:tcPr marL="${EM(0.06)}" marR="${EM(0.06)}" marT="${EM(0.02)}" marB="${EM(0.02)}" anchor="ctr">${ln('lnL')}${ln('lnR')}${ln('lnT')}${ln('lnB', head ? null : 'E5E7EB')}${fill ? solid(fill) : '<a:noFill/>'}</a:tcPr></a:tc>`; }).join('')}</a:tr>`;
    return `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="${nid()}" name="Tabla ${pId}"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr><p:xfrm><a:off x="${EM(x)}" y="${EM(y)}"/><a:ext cx="${EM(w)}" cy="${EM(rh * (rows.length + 1))}"/></p:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblPr firstRow="1"/><a:tblGrid>${widths.map(v => `<a:gridCol w="${EM(v)}"/>`).join('')}</a:tblGrid>${tr(d.head, 0)}${rows.map((r, i) => tr(r.c, i + 1, r.cls, r.cc)).join('')}</a:tbl></a:graphicData></a:graphic></p:graphicFrame>`;
  }
  function logoInfo(){ const u = A.logo && A.logo(); if (!u) return null;
    try{ const b = Uint8Array.from(atob(u.split(',')[1]), c => c.charCodeAt(0)), u32 = i => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0; if (b[1] !== 0x50 || b[2] !== 0x4E) return null; return {bytes:b, w:u32(16), h:u32(20)}; }catch(e){ return null; } }
  async function deck(){
    pId = 2; const I = items().slice().sort((a, b) => a.y - b.y || a.x - b.x), lg = logoInfo(), title = A.name() || A.appName(), out = [], M0 = 0.55, CW = SW - 2 * M0, lgM = lg ? [{rid:'rIdLogo', name:'logo.png', bytes:lg.bytes}] : []; let nImg = 0;
    const logoAt = (x, y, mw, mh, right) => { if (!lg || !lg.w) return ''; const s = Math.min(mw / lg.w, mh / lg.h), w = lg.w * s, h = lg.h * s; return pic(right ? x - w : x, y + (mh - h) / 2, w, h, 'rIdLogo'); };
    const date = new Date().toLocaleDateString(A.loc(), {day:'numeric', month:'long', year:'numeric'});
    const plate = lg && lg.w ? Math.min(2.4 / lg.w, 0.62 / lg.h) * lg.w + 0.3 : 0;
    out.push({xml:shape(0, 0, SW, SH, {fill:PCN.navy}) + shape(0, SH - 0.18, SW, 0.18, {fill:PCN.blue}) + shape(M0, 3.0, 1.1, 0.07, {fill:'9DC3E6'}) + box(M0, 3.22, CW, 1.2, title, {size:40, bold:true, color:PCN.white})
      + box(M0, 4.45, CW, 0.45, `${L('Panel', 'Dashboard')} · ${A.appName()}`, {size:18, color:'BDD7EE'}) + box(M0, 4.95, CW, 0.4, date, {size:14, color:'9DC3E6'})
      + (plate ? shape(M0, 0.5, plate, 0.86, {fill:PCN.white, geom:'roundRect', adj:9000}) + logoAt(M0 + 0.15, 0.62, 2.4, 0.62) : ''), media:lgM});
    const frame = (sec, head) => box(M0, 0.32, 9, 0.26, String(sec).toUpperCase(), {size:10, bold:true, color:PCN.blue, spc:120}) + box(M0, 0.58, 10.6, 0.6, head, {size:24, bold:true, color:PCN.navy, anchor:'ctr'})
      + shape(M0, 1.26, CW, 0.025, {fill:PCN.line}) + logoAt(SW - M0, 0.4, 1.8, 0.66, true) + box(M0, 7.06, 8, 0.25, title, {size:9, color:PCN.muted}) + box(SW - M0 - 2, 7.06, 2, 0.25, '§P§', {size:9, color:PCN.muted, align:'r'});
    const img = async (g, x, y, w, h) => { const b = new Uint8Array(await (await png(g, 3, false)).arrayBuffer()), name = `img${++nImg}.png`, rid = 'rIdImg' + nImg, s = Math.min(w / g.W, h / g.H), pw = g.W * s, ph = g.H * s;
      return {xml:pic(x + (w - pw) / 2, y + (h - ph) / 2, pw, ph, rid), media:{rid, name, bytes:b}}; };
    // indicadores: tarjetas nativas, 4 por fila y 8 por diapositiva
    const KP = I.filter(i => i.k === 'kpi').map(i => ({i, d:itemData(i)})).filter(x => x.d);
    for (let s = 0; s < KP.length; s += 8){ const part = KP.slice(s, s + 8), rowsN = Math.ceil(part.length / 4), cw = (CW - 0.3 * 3) / 4, ch = rowsN > 1 ? 2.45 : 2.9;
      let xml = frame(L('Panel', 'Dashboard'), L('Indicadores clave', 'Key indicators') + (s ? L(' (cont.)', ' (cont.)') : ''));
      part.forEach(({i, d}, j) => { const k = d.kpi, x = M0 + (j % 4) * (cw + 0.3), y = 1.6 + Math.floor(j / 4) * (ch + 0.3), col = k.tone === 'neg' ? 'B42318' : k.tone === 'pos' ? '107C10' : PCN.navy;
        xml += shape(x, y, cw, ch, {fill:'F7F9FC', line:PCN.line, geom:'roundRect', adj:6000}) + shape(x, y + 0.12, 0.07, ch - 0.24, {fill:PCN.blue}) + box(x + 0.25, y + 0.2, cw - 0.4, 0.5, i.title || d.title, {size:12, bold:true, color:PCN.muted})
          + box(x + 0.25, y + 0.72, cw - 0.4, 0.7, fmtv(k.value, k.fmt), {size:k.cols ? 24 : 28, bold:true, color:col, anchor:'ctr'}) + (k.sub ? box(x + 0.25, y + 1.45, cw - 0.4, 0.45, k.sub, {size:10, color:PCN.muted}) : '')
          + (k.cols ? box(x + 0.25, y + 1.9, cw - 0.4, 0.45, k.cols.map(c => `${c.l}: ${fmtv(c.v, c.fmt || k.fmt)}`).join('   ·   '), {size:9.5, color:PCN.ink}) : '')
          + (k.bar != null ? shape(x + 0.25, y + ch - 0.32, cw - 0.5, 0.07, {fill:'E5E7EB'}) + shape(x + 0.25, y + ch - 0.32, Math.max(0.02, (cw - 0.5) * Math.max(0, Math.min(1, k.bar))), 0.07, {fill:PCN.blue}) : ''); });
      out.push({xml, media:lgM}); }
    // resto: tablas nativas a ancho completo; gráficos como imagen (dos por diapositiva si son de media anchura)
    const R = I.filter(i => i.k !== 'kpi');
    for (let n = 0; n < R.length; n++){ const it = R[n], d = itemData(it); if (!d) continue; const t = it.title || d.title, half = (+it.w || 6) <= 6;
      const nx = R[n + 1], dn = nx && itemData(nx);
      if (half && nx && d.kind !== 'note' && dn && dn.kind !== 'note' && (+nx.w || 6) <= 6 && Math.abs((nx.y || 0) - (it.y || 0)) < 60 && dn && !(d.kind === 'table' && (d.rows.length > 15 || d.head.length > 7)) && !(dn.kind === 'table' && (dn.rows.length > 15 || dn.head.length > 7))){
        const hw = (CW - 0.5) / 2, media = [...lgM]; let xml = frame(L('Panel', 'Dashboard'), `${t} · ${nx.title || dn.title}`.slice(0, 90));
        for (const [q, dq, x] of [[it, d, M0], [nx, dn, M0 + hw + 0.5]]){
          xml += box(x, 1.5, hw, 0.32, q.title || dq.title, {size:14, bold:true, color:PCN.navy}) + (dq.sub ? box(x, 1.83, hw, 0.25, dq.sub, {size:9.5, color:PCN.muted}) : '');
          if (dq.kind === 'table') xml += ptable(x, 2.2, hw, dq, 15);
          else { const g = dq.kind === 'kpi' ? kpiSVG(q.title || dq.title, dq.kpi) : chartSVG(dq, {w:760, h:500, screen:true}), m = await img(g, x, 2.2, hw, 4.65); xml += m.xml; media.push(m.media); } }
        out.push({xml, media}); n++; continue; }
      if (d.kind === 'table' && d.head.length <= 14){ const per = 17;
        for (let k = 0; k < Math.max(1, d.rows.length); k += per) out.push({xml:frame(L('Panel', 'Dashboard'), t + (k ? L(' (cont.)', ' (cont.)') : '')) + (d.sub && !k ? box(M0, 1.36, CW, 0.25, d.sub, {size:10, color:PCN.muted}) : '') + ptable(M0, 1.7, CW, Object.assign({}, d, {rows:d.rows.slice(k, k + per)}), per), media:lgM});
        continue; }
      if (d.kind === 'note') { const lines = noteLines(d.text, 88), per = 14;
        for (let k=0;k<Math.max(1,lines.length);k+=per){ const part=lines.slice(k,k+per), fs=Math.max(11,Math.min(20,Math.floor(340/Math.max(1,part.length))));
          out.push({xml:frame(L('Panel','Dashboard'), t + (k ? L(' (cont.)',' (cont.)') : '')) + box(M0,1.55,CW,5.25,part,{size:fs,color:PCN.ink}),media:lgM}); } continue; }
      if (d.kind === 'chart'){ const a = await img(chartSVG(d, {w:1300, h:600, screen:true}), M0, 1.65, CW, 5.25); out.push({xml:frame(L('Panel', 'Dashboard'), t) + (d.sub ? box(M0, 1.34, CW, 0.25, d.sub, {size:10.5, color:PCN.muted}) : '') + a.xml, media:[...lgM, a.media]}); continue; }
      const a = await img(itemSVG(it, {w:1300, h:620}), M0, 1.5, CW, 5.4); out.push({xml:frame(L('Panel', 'Dashboard'), t) + (d.sub ? box(M0, 1.32, CW, 0.22, d.sub, {size:10, color:PCN.muted}) : '') + a.xml, media:[...lgM, a.media]}); }
    return out.map((s, i) => ({xml:s.xml.replace(/§P§/g, String(i + 1)), media:s.media}));
  }
  function pptx(slides){
    const ct = 'application/vnd.openxmlformats-officedocument.presentationml', X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
    const rel = rs => `${X}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rs.map(([id, type, tg]) => `<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${type}" Target="${tg}"/>`).join('')}</Relationships>`;
    const tree = inner => `<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>${inner}</p:spTree>`;
    const clr = (n, v) => `<a:${n}><a:srgbClr val="${v}"/></a:${n}>`, f1 = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>', f3 = f1.repeat(3);
    const theme = `${X}<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Panel"><a:themeElements><a:clrScheme name="Panel">${clr('dk1', '1F2937')}${clr('lt1', 'FFFFFF')}${clr('dk2', PCN.navy)}${clr('lt2', 'F4F6F9')}${clr('accent1', '1F4E79')}${clr('accent2', '2E75B6')}${clr('accent3', '9DC3E6')}${clr('accent4', 'C55A11')}${clr('accent5', '548235')}${clr('accent6', 'BF9000')}${clr('hlink', '2E75B6')}${clr('folHlink', '6B7280')}</a:clrScheme><a:fontScheme name="Panel"><a:majorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme><a:fmtScheme name="Panel"><a:fillStyleLst>${f3}</a:fillStyleLst><a:lnStyleLst><a:ln w="6350">${f1}</a:ln><a:ln w="12700">${f1}</a:ln><a:ln w="19050">${f1}</a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst>${f3}</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`;
    const files = [
      ['[Content_Types].xml', `${X}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/ppt/presentation.xml" ContentType="${ct}.presentation.main+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="${ct}.slideMaster+xml"/><Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="${ct}.slideLayout+xml"/><Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/><Override PartName="/ppt/presProps.xml" ContentType="${ct}.presProps+xml"/><Override PartName="/ppt/viewProps.xml" ContentType="${ct}.viewProps+xml"/><Override PartName="/ppt/tableStyles.xml" ContentType="${ct}.tableStyles+xml"/>${slides.map((_, i) => `<Override PartName="/ppt/slides/slide${i + 1}.xml" ContentType="${ct}.slide+xml"/>`).join('')}</Types>`],
      ['_rels/.rels', rel([['rId1', 'officeDocument', 'ppt/presentation.xml']])],
      ['ppt/presentation.xml', `${X}<p:presentation ${PNS} saveSubsetFonts="1"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${slides.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 10}"/>`).join('')}</p:sldIdLst><p:sldSz cx="${EM(SW)}" cy="${EM(SH)}"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`],
      ['ppt/_rels/presentation.xml.rels', rel([['rId1', 'slideMaster', 'slideMasters/slideMaster1.xml'], ['rId2', 'theme', 'theme/theme1.xml'], ['rId3', 'presProps', 'presProps.xml'], ['rId4', 'viewProps', 'viewProps.xml'], ['rId5', 'tableStyles', 'tableStyles.xml'], ...slides.map((_, i) => [`rId${i + 10}`, 'slide', `slides/slide${i + 1}.xml`])])],
      ['ppt/presProps.xml', `${X}<p:presentationPr ${PNS}/>`],
      ['ppt/viewProps.xml', `${X}<p:viewPr ${PNS}><p:normalViewPr><p:restoredLeft sz="15620"/><p:restoredTop sz="94660"/></p:normalViewPr><p:gridSpacing cx="76200" cy="76200"/></p:viewPr>`],
      ['ppt/tableStyles.xml', `${X}<a:tblStyleLst xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" def="{5C22544A-7EE6-4342-B048-85BDC9FD1C3A}"/>`],
      ['ppt/theme/theme1.xml', theme],
      ['ppt/slideMasters/slideMaster1.xml', `${X}<p:sldMaster ${PNS}><p:cSld><p:bg><p:bgPr>${solid('FFFFFF')}<a:effectLst/></p:bgPr></p:bg>${tree('')}</p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>`],
      ['ppt/slideMasters/_rels/slideMaster1.xml.rels', rel([['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'], ['rId2', 'theme', '../theme/theme1.xml']])],
      ['ppt/slideLayouts/slideLayout1.xml', `${X}<p:sldLayout ${PNS} type="blank" preserve="1"><p:cSld name="Blank">${tree('')}</p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`],
      ['ppt/slideLayouts/_rels/slideLayout1.xml.rels', rel([['rId1', 'slideMaster', '../slideMasters/slideMaster1.xml']])],
      ...[...new Map(slides.flatMap(s => s.media || []).map(m => [m.name, m])).values()].map(m => ['ppt/media/' + m.name, m.bytes]),
      ...slides.flatMap((sl, i) => [[`ppt/slides/slide${i + 1}.xml`, `${X}<p:sld ${PNS}><p:cSld>${tree(sl.xml)}</p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`],
        [`ppt/slides/_rels/slide${i + 1}.xml.rels`, rel([['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'], ...(sl.media || []).map(m => [m.rid, 'image', '../media/' + m.name])])]]),
    ];
    return new Blob([zip(files)], {type:'application/vnd.openxmlformats-officedocument.presentationml.presentation'});
  }
  // zip sin compresión (texto o bytes)
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++){ let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function zip(files){
    const enc = new TextEncoder(), parts = [], cen = []; let off = 0;
    const u16 = v => [v & 255, (v >>> 8) & 255], u32 = v => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255];
    files.forEach(([name, data]) => { const nb = enc.encode(name), db = typeof data === 'string' ? enc.encode(data) : data; let c = 0xFFFFFFFF; for (let i = 0; i < db.length; i++) c = CRC[(c ^ db[i]) & 255] ^ (c >>> 8); const crc = (c ^ 0xFFFFFFFF) >>> 0;
      const head = [...u32(0x04034b50), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(db.length), ...u32(db.length), ...u16(nb.length), ...u16(0)];
      parts.push(new Uint8Array(head), nb, db);
      cen.push(new Uint8Array([...u32(0x02014b50), ...u16(20), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(db.length), ...u32(db.length), ...u16(nb.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(off)]), nb);
      off += head.length + nb.length + db.length; });
    const cs = cen.reduce((s, b) => s + b.length, 0);
    return new Blob([...parts, ...cen, new Uint8Array([...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(files.length), ...u16(files.length), ...u32(cs), ...u32(off), ...u16(0)])]);
  }
  const slug = () => fileName(A.name() || A.appName());
  async function exportDeck(slides){
    if (!items().length) return A.alert(L('El panel está vacío.', 'The dashboard is empty.'));
    A.toast(L('Preparando la presentación…', 'Preparing the presentation…'));
    try{ const blob = pptx(await deck()), name = `${slug()}_panel_${new Date().toISOString().slice(0, 10)}.pptx`;
      if (slides && A.gas){ const b64 = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(blob); });
        try{ const url = await A.gas('saveConverted', name.replace(/\.pptx$/, ''), b64, blob.type, 'slides'); if (await A.confirm(L('Presentación de Google creada en Drive. ¿Abrirla?', 'Google Slides presentation created in Drive. Open it?'))) window.open(url, '_blank'); return; }
        catch(e){ A.toast(L('No se pudo convertir a Google Slides; se guarda como PowerPoint', 'Could not convert to Google Slides; saving as PowerPoint')); } }
      A.download(name, blob); }
    catch(e){ A.alert(L('No se pudo crear la presentación: ', 'Could not create the presentation: ') + (e.message || e)); }
  }
  // exportación de la vista del análisis a Excel (hoja sencilla)
  function xlsx(name, rows){
    const x = v => String(v).replace(/[&<>"]/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;'}[c])), col = i => { let s = ''; i++; while (i){ const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
    const data = rows.map((r, ri) => `<row r="${ri + 1}">${r.map((v, ci) => v === '' || v == null ? '' : typeof v === 'number' || v && typeof v === 'object' && typeof v.v === 'number' ? `<c r="${col(ci)}${ri + 1}" s="${v && v.c && 'gar'.includes(v.c) ? (v.pct ? 7 : 4) + 'gar'.indexOf(v.c) : v && v.pct ? '3' : '1'}"><v>${typeof v === 'number' ? v : v.v}</v></c>` : `<c r="${col(ci)}${ri + 1}" t="inlineStr"${ri < 2 ? ' s="2"' : ''}><is><t xml:space="preserve">${x(v)}</t></is></c>`).join('')}</row>`).join('');
    return new Blob([zip([['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>'],
      ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
      ['xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${x(name).slice(0, 31)}" sheetId="1" r:id="rId1"/></sheets></workbook>`],
      ['xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'],
      ['xl/styles.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="5"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FF166534"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FF92400E"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FF991B1B"/><name val="Calibri"/></font></fonts><fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFDCFCE7"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFEF3C7"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFEE2E2"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="10"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="10" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="4" fontId="2" fillId="2" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1"/><xf numFmtId="4" fontId="3" fillId="3" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1"/><xf numFmtId="4" fontId="4" fillId="4" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1"/><xf numFmtId="10" fontId="2" fillId="2" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1"/><xf numFmtId="10" fontId="3" fillId="3" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1"/><xf numFmtId="10" fontId="4" fillId="4" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1"/></cellXfs></styleSheet>'],
      ['xl/worksheets/sheet1.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${data}</sheetData></worksheet>`]])], {type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
  }
  function pvXls(){
    const P = cfg(), X = compute(P), G = grid(P, X), V = P.vals, R = P.rows;
    const num = c => { if (c.v == null || typeof c.v === 'number' && !isFinite(c.v)) return ''; const f = X.pf(c.ct || [], c.n), pct = f === 'pct' || !f && mfmt(X.M[c.n]) === 'pct', rc = ruleHit(P, X, c); return rc ? {v:c.v, pct, c:rc} : pct ? {v:c.v, pct:true} : c.v; };
    const hdr = [...(R.length ? R.map(k => dim(k)[1]) : ['']), ...G.cols.flatMap(ct => V.map(v => colHead(G, ct, v, V))), ...(G.withTot ? V.map(v => 'Total' + (V.length > 1 ? ' · ' + valName(v) : '')) : [])];
    const rows = [[`${L('Análisis', 'Analysis')} · ${A.name() || A.appName()} · ${srcLabel(P.src)}`], hdr, ...G.body.map(r => [...(R.length ? (r.full || r.labels) : r.labels), ...r.cells.map(num)])];
    if (G.foot) rows.push(['Total', ...R.slice(1).map(() => ''), ...G.foot.map(num)]);
    A.download(`${slug()}_analisis_${new Date().toISOString().slice(0, 10)}.xlsx`, xlsx(L('Análisis', 'Analysis'), rows));
  }

  /* ======================= modo presentación (diapositivas a pantalla completa dentro de la app) ======================= */
  // Mismo orden y agrupación que la exportación a PowerPoint, pero en HTML/SVG: portada, indicadores (hasta 8 por
  // diapositiva), tarjetas de media anchura de la misma fila de dos en dos, cuadros paginados y gráficos a todo el ancho.
  const PW = 1280, PH = 720, BW = PW - 112, BH = 516;
  function noteLines(text, max){ return String(text || '').split('\n').flatMap(s => { const a=[]; while(s.length>max){ let i=s.lastIndexOf(' ',max); if(i<1)i=max; a.push(s.slice(0,i)); s=s.slice(i).trimStart(); } a.push(s); return a; }); }
  function presSlides(){
    const I = items().slice().sort((a, b) => a.y - b.y || a.x - b.x), title = A.name() || A.appName(), lg = A.logo && A.logo(), out = [];
    const date = new Date().toLocaleDateString(A.loc(), {day:'numeric', month:'long', year:'numeric'});
    out.push({cls:'kp-cv', html:`<div class="kp-cover">${lg ? `<div class="kp-plate"><img src="${lg}" alt=""></div>` : ''}<div class="kp-rule"></div><h1>${esc(title)}</h1>
      <p class="kp-st">${esc(L('Panel', 'Dashboard'))} · ${esc(A.appName())}</p><p class="kp-dt">${esc(date)}</p></div>`});
    const frame = (head, sub, body) => out.push({cls:'kp-c', html:`<div class="kp-h"><div class="kp-ht"><div class="kp-sec">${esc(A.appName())}</div><h2>${esc(head)}</h2>${sub ? `<div class="kp-sub">${esc(sub)}</div>` : ''}</div>${lg ? `<img class="kp-lg" src="${lg}" alt="">` : ''}</div>
      <div class="kp-body">${body}</div><div class="kp-f"><span>${esc(title)}</span><span class="kp-n"></span></div>`});
    const big = (s, n) => { const l = String(s).length; return n <= 4 ? (l <= 9 ? 50 : l <= 13 ? 42 : l <= 17 ? 34 : 28) : (l <= 9 ? 40 : l <= 13 ? 34 : l <= 17 ? 28 : 24); };
    const kpiCard = (it, d, j, n) => { const k = d.kpi, v = fmtv(k.value, k.fmt);
      return `<div class="kp-kpi" style="--d:${j}"><div class="l">${esc(it.title || d.title)}</div><div class="v ${k.tone || ''}" style="font-size:${big(v, n)}px">${esc(v)}</div>${k.sub ? `<div class="s">${esc(k.sub)}</div>` : ''}
        ${k.cols ? `<div class="kp-kc">${k.cols.map(c => `<div><div class="cl">${esc(c.l)}</div><div class="cv">${esc(fmtv(c.v, c.fmt || k.fmt))}</div></div>`).join('')}</div>` : ''}
        ${k.bar != null ? `<div class="kp-bar"><i style="width:${Math.max(0, Math.min(100, k.bar * 100))}%"></i></div>` : ''}${k.foot ? `<div class="s ft">${esc(k.foot)}</div>` : ''}</div>`; };
    const table = (d, rows, small) => { const lead = d.lead || 1, n = d.head.length, fs = small ? (rows.length <= 6 ? 17 : 15) : rows.length <= 6 ? 22 : 18;   // se reduce después hasta que quepa
      return `<table class="kp-t" style="font-size:${fs}px"><thead><tr>${d.head.map((h, i) => `<th class="${i >= lead ? 'num' : ''}">${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr class="${r.cls || ''}">${r.c.map((c, i) => { const s = typeof c === 'number' ? A.fmt(c) : String(c ?? ''), rc = r.cc && r.cc[i] && RCLR[r.cc[i]];
        return `<td class="${i >= lead || (d.align && d.align[i] === 'r') ? 'num' : ''}${!rc && i >= lead && /^-|^−/.test(s) ? ' neg' : ''}" title="${esc(s)}"${rc ? ` style="background:${rc.bg}!important;color:${rc.fg};font-weight:700"` : ''}>${esc(s)}</td>`; }).join('')}</tr>`).join('')}</tbody></table>`; };
    const chart = (d, w, h) => `<div class="kp-chart t-${d.type || 'col'}">${chartSVG(d, {w, h, screen:true}).svg}</div>`;
    // indicadores
    const KP = I.filter(i => i.k === 'kpi').map(i => ({i, d:itemData(i)})).filter(x => x.d);
    for (let s = 0; s < KP.length; s += 8){ const part = KP.slice(s, s + 8), n = part.length, cols = n <= 4 ? n : Math.ceil(n / 2);
      frame(L('Indicadores clave', 'Key indicators') + (s ? L(' (cont.)', ' (cont.)') : ''), '', `<div class="kp-kpis${n <= 4 ? ' one' : ''}" style="grid-template-columns:repeat(${cols},minmax(0,${n <= 2 ? '380px' : '1fr'}))">${part.map(({i, d}, j) => kpiCard(i, d, j, n)).join('')}</div>`); }
    // resto
    const R = I.filter(i => i.k !== 'kpi'), pairable = d => d && d.kind !== 'note' && !(d.kind === 'table' && (d.rows.length > 11 || d.head.length > 6));
    for (let n = 0; n < R.length; n++){ const it = R[n], d = itemData(it); if (!d) continue; const t = it.title || d.title, nx = R[n + 1], dn = nx && itemData(nx);
      if ((+it.w || 6) <= 6 && nx && (+nx.w || 6) <= 6 && Math.abs((nx.y || 0) - (it.y || 0)) < 60 && pairable(d) && pairable(dn)){
        const hw = (BW - 48) / 2, col = (q, dq) => `<div class="kp-col"><h3>${esc(q.title || dq.title)}</h3>${dq.sub ? `<div class="s">${esc(dq.sub)}</div>` : '<div class="s"></div>'}
          <div class="kp-cb">${dq.kind === 'table' ? table(dq, dq.rows, true) : chart(dq, hw, BH - 70)}</div></div>`;
        frame(`${t} · ${nx.title || dn.title}`.slice(0, 80), '', `<div class="kp-pair">${col(it, d)}${col(nx, dn)}</div>`); n++; continue; }
      if (d.kind === 'note'){ const lines=noteLines(d.text,100), per=12;
        for(let k=0;k<Math.max(1,lines.length);k+=per){ const part=lines.slice(k,k+per), fs=Math.max(14,Math.min(28,Math.floor(480/Math.max(1,part.length)/1.55)));
          frame(t + (k ? L(' (cont.)',' (cont.)') : ''), '', `<div class="kp-note" style="font-size:${fs}px">${part.map(s=>`<div>${esc(s || ' ')}</div>`).join('')}</div>`); } continue; }
      if (d.kind === 'table'){ const per = d.head.length > 12 ? 14 : 12;
        for (let k = 0; k < Math.max(1, d.rows.length); k += per) frame(t + (k ? L(' (cont.)', ' (cont.)') : ''), k ? '' : d.sub, `<div class="kp-tw">${table(d, d.rows.slice(k, k + per))}</div>`);
        continue; }
      frame(t, d.sub, chart(d, BW, BH - 6)); }
    const N = out.length; return out.map((s, i) => Object.assign(s, {html:s.html.replace('<span class="kp-n"></span>', `<span class="kp-n">${i + 1} / ${N}</span>`)}));
  }
  const fsEl = () => document.fullscreenElement || document.webkitFullscreenElement;
  function present(){
    if (!items().length) return A.alert(L('El panel está vacío.', 'The dashboard is empty.'));
    if (!document.getElementById('kp-css')){ const st = document.createElement('style'); st.id = 'kp-css'; st.textContent = PCSS; document.head.appendChild(st); }
    const sl = presSlides(), N = sl.length; let cur = 0, idleT = 0;
    const m = document.createElement('div'); m.className = 'kpres'; m.tabIndex = -1; m.setAttribute('role', 'dialog'); m.setAttribute('aria-label', L('Presentación del panel', 'Dashboard presentation'));
    m.innerHTML = `<div class="kp-stage"><div class="kp-deck" style="width:${PW}px;height:${PH}px">${sl.map((s, i) => `<div class="kp-slide ${s.cls}" data-i="${i}" aria-hidden="true">${s.html}</div>`).join('')}</div></div>
      <div class="kp-prog"><i></i></div>
      <div class="kp-ctl"><button data-kp="prev" title="${esc(L('Anterior (←)', 'Previous (←)'))}">‹</button><span class="kp-cnt"></span><button data-kp="next" title="${esc(L('Siguiente (→ o espacio)', 'Next (→ or space)'))}">›</button>
        <span class="kp-sep"></span><button data-kp="grid" title="${esc(L('Ver todas las diapositivas (G)', 'All slides (G)'))}">▦</button><button data-kp="fs" title="${esc(L('Pantalla completa (F)', 'Full screen (F)'))}">⛶</button><button data-kp="close" title="${esc(L('Salir (Esc)', 'Exit (Esc)'))}">✕</button></div>
      <div class="kp-hint" role="status"></div><div class="kp-grid" hidden></div>`;
    document.body.appendChild(m); document.documentElement.classList.add('kp-on');
    const deckEl = m.querySelector('.kp-deck'), slides = [...m.querySelectorAll('.kp-slide')], grid = m.querySelector('.kp-grid');
    const fit = () => { const s = Math.min((m.clientWidth || innerWidth) / PW, (m.clientHeight || innerHeight) / PH); deckEl.style.transform = `translate(-50%,-50%) scale(${s})`; };
    const go = i => { cur = Math.max(0, Math.min(N - 1, i)); slides.forEach((s, j) => { s.classList.toggle('on', j === cur); s.classList.toggle('past', j < cur); s.setAttribute('aria-hidden', j === cur ? 'false' : 'true'); });
      m.querySelector('.kp-cnt').textContent = `${cur + 1} / ${N}`; m.querySelector('.kp-prog i').style.width = `${(cur + 1) / N * 100}%`; };
    const wake = () => { m.classList.remove('idle'); clearTimeout(idleT); idleT = setTimeout(() => { if (grid.hidden) m.classList.add('idle'); }, 2600); };
    const fsToggle = () => { if (fsEl()) return (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      const rq = m.requestFullscreen || m.webkitRequestFullscreen; let p; try{ p = rq && rq.call(m); }catch(e){ p = Promise.reject(e); }
      if (!rq) p = Promise.reject(); if (p && p.catch) p.catch(() => hint(L('Para verla a pantalla completa usa la del navegador: ⌃⌘F en Mac o F11 en Windows.', 'For full screen use the browser’s: ⌃⌘F on Mac or F11 on Windows.'))); };
    const hint = t => { const h = m.querySelector('.kp-hint'); h.textContent = t; h.classList.add('on'); clearTimeout(h._t); h._t = setTimeout(() => h.classList.remove('on'), 5000); };
    const gridToggle = on => { if (on === undefined) on = grid.hidden;
      if (on){ grid.innerHTML = `<div class="kp-gh">${esc(L('Todas las diapositivas', 'All slides'))}<span>${esc(L('Pulsa una para ir a ella', 'Click one to go to it'))}</span></div><div class="kp-gl">${sl.map((s, i) => `<button class="kp-th${i === cur ? ' cur' : ''}" data-go="${i}"><div class="kp-ts"></div><span>${i + 1}</span></button>`).join('')}</div>`;
        grid.querySelectorAll('.kp-ts').forEach((t, i) => { const c = slides[i].cloneNode(true); c.className = slides[i].className.replace(/\b(past|on)\b/g, '') + ' on still'; c.removeAttribute('aria-hidden'); t.appendChild(c); });
        grid.hidden = false; m.classList.remove('idle'); const c = grid.querySelector('.cur'); if (c) c.scrollIntoView({block:'center'}); }
      else { grid.hidden = true; grid.innerHTML = ''; } };
    const close = () => { document.documentElement.classList.remove('kp-on'); removeEventListener('keydown', onKey, true); removeEventListener('resize', fit); clearTimeout(idleT); if (fsEl()) try{ (document.exitFullscreen || document.webkitExitFullscreen).call(document); }catch(e){} m.remove(); };
    const onKey = ev => { const k = ev.key; let hit = true;
      if (!grid.hidden && k === 'Escape') gridToggle(false);
      else if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'].includes(k)) go(cur + 1);
      else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(k)) go(cur - 1);
      else if (k === 'Home') go(0); else if (k === 'End') go(N - 1);
      else if (k === 'Escape') close();
      else if (k === 'f' || k === 'F') fsToggle();
      else if (k === 'g' || k === 'G' || k === 'o' || k === 'O') gridToggle();
      else if (k === 'Tab' || ev.metaKey || ev.ctrlKey) hit = k === 'Tab'; else hit = true;
      if (hit){ ev.preventDefault(); ev.stopImmediatePropagation(); } wake(); };
    m.addEventListener('click', ev => { const b = ev.target.closest('[data-kp],[data-go]');
      if (b){ ev.stopPropagation(); if (b.dataset.go) { go(+b.dataset.go); gridToggle(false); return; } const a = b.dataset.kp;
        if (a === 'prev') go(cur - 1); else if (a === 'next') go(cur + 1); else if (a === 'grid') gridToggle(); else if (a === 'fs') fsToggle(); else if (a === 'close') close(); return; }
      if (!grid.hidden || ev.target.closest('.kp-ctl')) return;
      go(ev.clientX < innerWidth * 0.3 ? cur - 1 : cur + 1); });
    let sx = null; m.addEventListener('pointerdown', ev => { if (ev.pointerType !== 'mouse') sx = ev.clientX; });
    m.addEventListener('pointerup', ev => { if (sx != null && Math.abs(ev.clientX - sx) > 50){ go(cur + (ev.clientX < sx ? 1 : -1)); ev.preventDefault(); } sx = null; });
    m.addEventListener('mousemove', wake);
    addEventListener('keydown', onKey, true); addEventListener('resize', fit);
    // cuadros que no caben en su hueco: se reduce la letra hasta que entren (ancho y alto, sin la escala de la diapositiva)
    m.querySelectorAll('.kp-deck .kp-t').forEach(t => { const box = t.closest('.kp-cb') || t.closest('.kp-body'); let fs = parseFloat(t.style.fontSize) || 14;
      while (fs > 8 && (t.offsetWidth > box.clientWidth + 1 || t.offsetHeight > box.clientHeight + 1)){ fs -= 0.5; t.style.fontSize = fs + 'px'; } });
    m.querySelectorAll('.kp-deck .kp-kpi .v, .kp-deck .kp-kc .cv').forEach(v => { let fs = parseFloat(getComputedStyle(v).fontSize) || 30;
      while (fs > 11 && v.scrollWidth > v.clientWidth + 1){ fs -= 1; v.style.fontSize = fs + 'px'; } });
    fit(); go(0); wake(); m.focus();
    fsToggle();   // se pide la pantalla completa con el mismo clic de «Presentar»; si no se puede, la presentación ocupa la ventana
  }
  const PCSS = `html.kp-on,html.kp-on body{overflow:hidden!important}.kpres *{box-sizing:border-box}.kpres h1,.kpres h2,.kpres h3,.kpres p{background:none;border:0;padding:0}
.kpres{position:fixed;inset:0;z-index:6000;background:#0B1424;color:#1F2937;font-family:'Segoe UI',-apple-system,BlinkMacSystemFont,Calibri,Arial,sans-serif;outline:none;overflow:hidden;-webkit-font-smoothing:antialiased}
.kpres.idle{cursor:none}.kp-stage{position:absolute;inset:0}
.kp-deck{position:absolute;left:50%;top:50%;transform-origin:center;box-shadow:0 30px 80px rgba(0,0,0,.45)}
.kp-slide{position:absolute;inset:0;background:#fff;overflow:hidden;opacity:0;visibility:hidden;transform:translateX(24px);transition:opacity .45s ease,transform .55s cubic-bezier(.2,.8,.2,1),visibility 0s .55s}
.kp-slide.past{transform:translateX(-24px)}
.kp-slide.on{opacity:1;visibility:visible;transform:none;transition:opacity .45s ease,transform .55s cubic-bezier(.2,.8,.2,1),visibility 0s}
.kp-slide.kp-c::before{content:'';position:absolute;left:0;top:0;right:0;height:6px;background:linear-gradient(90deg,#0C3B5E,#2E75B6 60%,#9DC3E6)}
.kp-cv{background:linear-gradient(135deg,#0A3150 0%,#0C3B5E 45%,#1F4E79 100%)}
.kp-cv::before{content:'';position:absolute;right:-180px;top:-160px;width:620px;height:620px;border-radius:50%;background:radial-gradient(circle,rgba(157,195,230,.20),rgba(157,195,230,0) 68%)}
.kp-cv::after{content:'';position:absolute;left:0;right:0;bottom:0;height:12px;background:linear-gradient(90deg,#2E75B6,#9DC3E6)}
.kp-cover{position:absolute;left:84px;right:84px;top:0;bottom:0;display:flex;flex-direction:column;justify-content:center;color:#fff}
.kp-plate{position:absolute;top:56px;left:0;background:#fff;border-radius:10px;padding:12px 18px;box-shadow:0 8px 24px rgba(0,0,0,.18)}.kp-plate img{display:block;max-height:58px;max-width:240px}
.kp-rule{width:96px;height:6px;border-radius:3px;background:#9DC3E6;margin:60px 0 26px}
.kp-cover h1{font-size:64px;line-height:1.08;font-weight:700;margin:0;letter-spacing:-.01em;max-width:1050px}
.kp-st{font-size:26px;color:#BDD7EE;margin:22px 0 0}.kp-dt{font-size:18px;color:#9DC3E6;margin:10px 0 0}
.kp-slide.on .kp-cover>*{animation:kpUp .7s cubic-bezier(.2,.8,.2,1) both}.kp-slide.on .kp-cover h1{animation-delay:.08s}.kp-slide.on .kp-st{animation-delay:.16s}.kp-slide.on .kp-dt{animation-delay:.22s}
.kp-h{position:absolute;left:56px;right:56px;top:34px;height:96px;display:flex;align-items:flex-end;gap:24px;border-bottom:1px solid #D6E0EC;padding-bottom:14px;box-sizing:border-box}
.kp-ht{flex:1;min-width:0}.kp-sec{font-size:12px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:#2E75B6}
.kp-h h2{font-size:32px;line-height:1.15;font-weight:700;color:#0C3B5E;margin:6px 0 0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.kp-sub{font-size:14px;color:#6B7280;margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.kp-lg{max-height:48px;max-width:180px;object-fit:contain;align-self:center}
.kp-body{position:absolute;left:56px;right:56px;top:150px;height:${BH}px;display:flex;flex-direction:column;justify-content:center}
.kp-f{position:absolute;left:56px;right:56px;bottom:18px;display:flex;justify-content:space-between;font-size:12px;color:#6B7280}
.kp-kpis{display:grid;gap:24px;justify-content:center}
.kp-kpi{position:relative;background:#F7F9FC;border:1px solid #D6E0EC;border-radius:14px;padding:24px 26px 22px 34px;min-height:210px;display:flex;flex-direction:column;box-sizing:border-box;overflow:hidden}
.kp-kpis.one .kp-kpi{min-height:300px;justify-content:center}
.kp-kpi::before{content:'';position:absolute;left:0;top:0;bottom:0;width:6px;background:linear-gradient(180deg,#2E75B6,#1F4E79)}
.kp-kpi .l{font-size:15px;font-weight:600;color:#6B7280;line-height:1.3;min-height:2.6em}
.kp-kpi .v{font-weight:700;color:#0C3B5E;margin:14px 0 6px;line-height:1.05;font-variant-numeric:tabular-nums;white-space:nowrap;letter-spacing:-.01em;overflow:hidden}
.kp-kpi .v.pos{color:#107C10}.kp-kpi .v.neg{color:#B42318}
.kp-kpi .s{font-size:13px;color:#6B7280;line-height:1.35}.kp-kpi .s.ft{margin-top:8px}
.kp-kc{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:12px;margin-top:auto;padding-top:14px;border-top:1px solid #E5E7EB}
.kp-kc .cl{font-size:12px;color:#6B7280}.kp-kc .cv{font-size:17px;font-weight:700;color:#1F2937;font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden}.kp-kc>div{min-width:0}
.kp-bar{height:8px;border-radius:4px;background:#E5E7EB;margin-top:14px;overflow:hidden}.kp-bar i{display:block;height:100%;border-radius:4px;background:#2E75B6}
.kp-slide.on .kp-kpi{animation:kpUp .6s cubic-bezier(.2,.8,.2,1) both;animation-delay:calc(var(--d) * 70ms + .1s)}
.kp-slide.on .kp-bar i{animation:kpBar 1s cubic-bezier(.2,.8,.2,1) both .4s}
.kp-chart svg{display:block;width:100%;height:auto}
.kp-slide.on .kp-chart:not(.t-pie) svg{animation:kpWipe 1s cubic-bezier(.3,.7,.2,1) both .15s}
.kp-slide.on .kp-chart.t-pie svg{animation:kpPop .7s cubic-bezier(.2,.8,.2,1) both .15s}
.kp-pair{display:grid;grid-template-columns:1fr 1fr;gap:48px;height:100%}
.kp-col{display:flex;flex-direction:column;min-width:0}.kp-col h3{font-size:19px;font-weight:600;color:#0C3B5E;margin:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.kp-col .s{font-size:13px;color:#6B7280;min-height:18px;margin:2px 0 10px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.kp-cb{flex:1;display:flex;flex-direction:column;justify-content:center;min-height:0}
.kp-tw{max-height:100%;overflow:hidden;border-radius:10px;border:1px solid #D6E0EC}
.kp-col .kp-t{border:1px solid #D6E0EC;border-radius:10px;overflow:hidden}
.kp-t{width:100%;border-collapse:separate;border-spacing:0;color:#1F2937;font-variant-numeric:tabular-nums}
.kp-t th,.kp-t td{font-size:inherit;line-height:1.35;height:auto}.kp-t th{background:#0C3B5E;color:#fff;font-weight:600;text-align:left;padding:.62em .8em;white-space:nowrap;border:0}.kp-t th.num{text-align:right}
.kp-t td{background:#fff;color:#1F2937;padding:.55em .8em;border-bottom:1px solid #E5E7EB;white-space:nowrap;max-width:360px;overflow:hidden;text-overflow:ellipsis}
.kp-t tbody tr:nth-child(even) td{background:#F9FAFB}.kp-t tbody tr:last-child td{border-bottom:0}
.kp-t .num{text-align:right}.kp-t td.neg{color:#B42318}
.kp-t tr.tot td{background:#DDEBF7!important;font-weight:700;color:#0C3B5E}.kp-t tr.grp td{background:#F2F6FB!important;font-weight:600}
.kp-slide.on .kp-t tbody tr{animation:kpFade .5s ease both}.kp-slide.on .kp-t tbody tr:nth-child(n+2){animation-delay:.05s}.kp-slide.on .kp-t tbody tr:nth-child(n+4){animation-delay:.1s}.kp-slide.on .kp-t tbody tr:nth-child(n+7){animation-delay:.15s}.kp-slide.on .kp-t tbody tr:nth-child(n+10){animation-delay:.2s}
.kp-slide.still,.kp-slide.still *{animation:none!important;transition:none!important}
.kp-prog{position:absolute;left:0;right:0;bottom:0;height:3px;background:rgba(255,255,255,.08)}.kp-prog i{display:block;height:100%;width:0;background:#2E75B6;transition:width .4s ease}
.kp-ctl{position:absolute;left:50%;bottom:18px;transform:translateX(-50%);display:flex;align-items:center;gap:4px;background:rgba(15,23,42,.82);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);border:1px solid rgba(255,255,255,.12);border-radius:999px;padding:5px 8px;color:#E5E7EB;font-size:13px;transition:opacity .3s,transform .3s;box-shadow:0 8px 30px rgba(0,0,0,.35)}
.kpres.idle .kp-ctl{opacity:0;transform:translate(-50%,10px);pointer-events:none}
.kp-ctl button{background:transparent;border:0;color:inherit;font:inherit;font-size:17px;line-height:1;min-width:34px;height:32px;border-radius:999px;cursor:pointer}.kp-ctl button:hover{background:rgba(255,255,255,.14)}
.kp-hint{position:absolute;left:50%;top:18px;transform:translate(-50%,-8px);background:rgba(15,23,42,.88);color:#E5E7EB;border:1px solid rgba(255,255,255,.14);border-radius:10px;padding:9px 16px;font-size:13.5px;opacity:0;pointer-events:none;transition:opacity .3s,transform .3s;z-index:3;max-width:90vw;text-align:center}.kp-hint.on{opacity:1;transform:translate(-50%,0)}
.kp-cnt{min-width:64px;text-align:center;font-variant-numeric:tabular-nums}.kp-sep{width:1px;height:18px;background:rgba(255,255,255,.18);margin:0 4px}
.kp-grid{position:absolute;inset:0;background:#0B1424;overflow:auto;padding:28px 40px 90px;z-index:2}
.kp-gh{color:#fff;font-size:18px;font-weight:600;margin:0 0 18px;display:flex;align-items:baseline;gap:14px}.kp-gh span{font-size:13px;font-weight:400;color:#9CA3AF}
.kp-gl{display:grid;grid-template-columns:repeat(auto-fill,minmax(256px,1fr));gap:22px}
.kp-th{background:none;border:0;padding:0;cursor:pointer;color:#9CA3AF;font:inherit;font-size:12px;text-align:left}
.kp-ts{position:relative;width:256px;height:144px;overflow:hidden;border-radius:6px;outline:2px solid transparent;outline-offset:3px;transition:outline-color .2s,transform .2s;background:#fff}
.kp-th:hover .kp-ts{transform:translateY(-2px);outline-color:rgba(157,195,230,.5)}.kp-th.cur .kp-ts{outline-color:#2E75B6}
.kp-ts .kp-slide{width:${PW}px;height:${PH}px;inset:auto;left:0;top:0;transform:scale(.2);transform-origin:0 0}
.kp-th span{display:block;margin-top:7px}
@keyframes kpUp{from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:none}}
@keyframes kpFade{from{opacity:0}to{opacity:1}}
@keyframes kpPop{from{opacity:0;transform:scale(.94)}to{opacity:1;transform:none}}
@keyframes kpWipe{from{clip-path:inset(0 100% 0 0)}to{clip-path:inset(0 0 0 0)}}
@keyframes kpBar{from{width:0}}
@media (prefers-reduced-motion:reduce){.kpres *{animation:none!important;transition:none!important}}`;

  /* ======================= eventos ======================= */
  const itemById = id => items().find(i => i.id === id);
  async function onClick(ev){
    const chipEl = ev.target.closest && ev.target.closest('.pvfields [data-drag]');
    if (chipEl && A.root.contains(chipEl)){ ev.stopImmediatePropagation(); const src = chipEl.dataset.drag; return pvMove(src, src.startsWith('m:') ? 'vals' : 'rows'); }
    const t = ev.target.closest && ev.target.closest('[data-kit]'); if (!t) return;
    ev.stopImmediatePropagation(); if (t.tagName === 'A') ev.preventDefault();
    const d = t.dataset, a = d.kit, u = U();
    switch (a){
      case 'pvAi': return pvAiRun();
      case 'dtClose': { const m = document.getElementById('kitModal'); if (m) m.remove(); dtl = null; return; }
      case 'dtXls': return detailXls();
      case 'pvRules': return rulesModal();
      case 'rClose': { const m = document.getElementById('kitModal'); if (m){ m.onchange = null; m.remove(); } return; }
      case 'rAdd': case 'rDel': case 'rEx': { const m = document.getElementById('kitModal'), P = m ? rulesRead(m) : cfg();
        if (a === 'rAdd') P.rules.push({m:'', op:'lt', a:0, c:'r'}); else if (a === 'rDel') P.rules.splice(+d.i, 1);
        else { const pv = P.vals.find(v => SHOW_PCT.includes(v.show || '')) || P.vals.find(v => mfmt(mea(v.m)) === 'pct') || P.vals[0]; if (pv) P.rules.push({m:pv.m, s:pv.show || 'val', op:'lt', a:-10, c:'r'}, {m:pv.m, s:pv.show || 'val', op:'gt', a:10, c:'g'}); }
        done(); return rulesModal(); }
      case 'pvAiUndo': return pvAiUndo();
      case 'pvAiAns': return pvAiRun('answer');
      case 'pvAiSkip': return pvAiRun('skip');
      case 'pvAiGo': return pvAiApplyPlan();
      case 'pvAiDrop': { const st = AIST(); st.ask = null; st.build = null; delete st.pending; st.note = ''; return done(); }
      case 'pvAiStop': { aiTok++; pvAiBusy = false; const st = AIST(); st.step = ''; st.note = L('Petición cancelada.', 'Request cancelled.'); return done(); }
      case 'pvAiPeek': { const st = AIST(); st.peek = st.peek === +d.i ? null : +d.i; return done(); }
      case 'pvRm': { const P = cfg(), z = zone(P, d.zone), i=+d.i, it = z.splice(i, 1)[0]; if(d.zone==='vals'&&P.sort&&P.sort.by==='val'){if(P.sort.i===i)P.sort=null;else if(P.sort.i>i)P.sort.i--;}if (d.zone !== 'vals'){ delete P.fsel[it]; delete P.flt[it]; delete P.per[it]; if (u.pvOpen === it) u.pvOpen = null; } return done(); }
      case 'pvToggle': u.pvColl = !u.pvColl; return done();
      case 'pvFold': { const r = lastPv && lastPv.G.body[+d.g]; if (!r || !r.key) return; const P = cfg(), F = P.fold || {d:null, o:[]}, i = F.o.indexOf(r.key); if (i >= 0) F.o.splice(i, 1); else F.o.push(r.key); P.fold = F; return done(); }
      case 'pvFoldAll': cfg().fold = d.v === '' ? null : {d:+d.v || 0, o:[]}; return done();
      case 'pvFopen': u.pvOpen = u.pvOpen === d.k ? null : d.k; u.pvFq = ''; if (u.pvOpen) u.pvColl = false; return done();
      case 'pvFclose': u.pvOpen = null; u.pvFq = ''; return done();
      case 'pvFall': case 'pvFnone': { const P = cfg(), k = d.k, q = norm(u.pvFq || '');
        if (!q){ setSel(P, k, a === 'pvFall' ? null : []); return done(); }
        const vals = fvals(P, k), cur = getSel(P, k), s = new Set(Array.isArray(cur) ? cur : vals); vals.filter(v => norm(lab(k, v) + ' ' + v).includes(q)).forEach(v => a === 'pvFall' ? s.add(v) : s.delete(v));
        setSel(P, k, vals.every(v => s.has(v)) ? null : [...s]); return done(); }
      case 'pvFclr': { const P = cfg(), k = d.k; setSel(P, k, null); if (P.flt[k]){ delete P.flt[k].lbl; delete P.flt[k].val; } if (P.per[k]){ delete P.per[k].from; delete P.per[k].to; delete P.per[k].rel; } return done(); }
      case 'pvRel': { const P = cfg(), pr = P.per[d.k] || (P.per[d.k] = {}); delete pr.from; delete pr.to; if (d.v) pr.rel = d.v; else delete pr.rel; return done(); }
      case 'pvCalc': delete u.cfEdit; return cfModal();
      case 'cfClose': case 'cfNew': case 'cfEdit': case 'cfIns': case 'cfUse': case 'cfDel': case 'cfSave': return cfAction(a, d);
      case 'pvSwap': { const P = cfg(), r = P.rows; P.rows = P.cols; P.cols = r; if(P.sort&&P.sort.by==='val'){const v=P.vals[P.sort.i];P.sort.i=P.vals.findIndex(x=>x.m===v.m);} return done(); }
      case 'pvReset': u.pv = pvNorm(null); u.pvViewId = null; u.pvOpen = null; u.pvFq = ''; return done();
      case 'pvXls': return pvXls();
      case 'pvSave': case 'pvSaveAs': case 'pvPin': { const P = cfg(), V = S().views; let cur = V.find(v => v.id === u.pvViewId);
        if (a === 'pvSaveAs' || !cur){ const name = ((await A.prompt(L('Nombre de la vista:', 'View name:'), `${L('Vista', 'View')} ${V.length + 1}`)) || '').trim(); if (!name) return; cur = {id:uid(), name, cfg:null}; V.push(cur); u.pvViewId = cur.id; A.saveUi(); }
        if (a !== 'pvPin' || JSON.stringify(pvNorm(cur.cfg)) !== JSON.stringify(P)) cur.cfg = JSON.parse(JSON.stringify(P));
        if (a === 'pvPin'){ const I = items(true), i = I.findIndex(x => x.k === 'view' && x.ref === cur.id); if (i >= 0){ I.splice(i, 1); A.toast(L('Quitado del Panel', 'Removed from the Dashboard')); } else { I.push({id:uid(), k:'view', ref:cur.id, w:6, show:'table'}); A.toast(L(`«${cur.name}» está en el Panel`, `“${cur.name}” is on the Dashboard`)); } }
        else A.toast(L(`Vista «${cur.name}» guardada`, `View “${cur.name}” saved`));
        return A.commit(); }
      case 'pvRen': { const v = S().views.find(v => v.id === u.pvViewId); if (!v) return; const name = ((await A.prompt(L('Nuevo nombre de la vista:', 'New view name:'), v.name)) || '').trim(); if (!name) return; v.name = name; return A.commit(); }
      case 'pvDelV': { const s = S(), v = s.views.find(v => v.id === u.pvViewId); if (!v || !await A.confirm(L(`¿Eliminar la vista «${v.name}»?`, `Delete view “${v.name}”?`))) return;
        s.views = s.views.filter(x => x !== v); if (s.panel.items) s.panel.items = s.panel.items.filter(i => !(i.k === 'view' && i.ref === v.id)); u.pvViewId = null; A.saveUi(); return A.commit(); }
      case 'sCopy': return slideExport(d.sv,'copy');
      case 'sPng': return slideExport(d.sv,'png');
      case 'sPptx': return slideExport(d.sv,'pptx');
      case 'sSlides': return slideExport(d.sv,'slides');
      case 'pAdd': return addModal();
      case 'pAddOk': return addApply();
      case 'pAddClose': { const m = document.getElementById('kitModal'); if (m) m.remove(); return; }
      case 'pNote': { const it={id:uid(),k:'note',title:L('Comentario','Comment'),text:'',w:12,x:0,y:0}; it.h=defH(it); const I=items(true); I.push(it); settle(I,it); return A.commit(); }
      case 'pAi': { if (!A.aiComments) return; const b=t; b.disabled=true; b.textContent=L('Generando…','Generating…');
        try{ const r=await A.aiComments(), period=String(r.period || ''), I=items(true); let it=I.find(x=>x.k==='note'&&x.ai&&String(x.period||'')===period);
          if(it&&it.edited&&!await A.confirm(L('Este comentario se ha editado. ¿Sustituirlo por el nuevo?','This comment has been edited. Replace it with the new one?'))) return;
          if(!it){ it={id:uid(),k:'note',w:12,x:0,y:0}; I.push(it); }
          Object.assign(it,{title:r.title||L('Comentario','Comment'),text:String(r.text||''),ai:true,period,edited:false}); it.h=defH(it); settle(I,it); return A.commit();
        }catch(e){ if(!(e&&e.cancelled)) A.alert(e&&e.message||String(e)); }finally{ b.disabled=false; b.textContent='✨ '+L('Generar comentarios','Generate comments'); } }
      case 'pTr': S().panel.transp = d.v === '1'; return A.commit();
      case 'pPres': return present();
      case 'pPptx': return exportDeck(false);
      case 'pSlides': return exportDeck(true);
      case 'pReset': if (!await A.confirm(L('¿Volver al panel propuesto por defecto? Se pierden los cambios de colocación y tamaño.', 'Back to the default dashboard? Layout and size changes are lost.'))) return; K.resetPanel(); return A.commit();
      case 'pW': { const it = itemById(d.kid); if (!it) return; const I = items(), pos = o => [o.x, o.y, o.w, o.h];
        if (it.w < 12){
          // ampliar: se guarda dónde estaba esta tarjeta y las demás, para poder volver exactamente a como estaba
          const before = {}; I.forEach(o => before[o.id] = pos(o)); it.w = 12; it.x = 0; settle(I, it);
          const after = {}; I.forEach(o => after[o.id] = pos(o)); it.rs = {before, after};
        } else if (it.rs && it.rs.before[it.id]){
          // volver al tamaño anterior: la tarjeta recupera su sitio y las que se apartaron al ampliarla vuelven al suyo (si no se han tocado)
          const {before, after} = it.rs; I.forEach(o => { if (o !== it && after[o.id] && before[o.id] && after[o.id].join() === pos(o).join()) o.y = before[o.id][1]; });
          [it.x, it.y, it.w, it.h] = before[it.id]; delete it.rs; settle(I, it);
        } else { it.w = 6; if (it.x + it.w > 12) it.x = 12 - it.w; settle(I, it); }
        return A.commit(); }
      case 'pCompact': compact(items()); return A.commit();
      case 'pCopy': return copyItem(itemById(d.kid));
      case 'pPng': return pngItem(itemById(d.kid));
      case 'pRen': { const it = itemById(d.kid); if (!it) return; const dd = itemData(it), n = await A.prompt(L('Título de la tarjeta (vacío = el original):', 'Card title (empty = the original):'), it.title || (dd && dd.title) || ''); if (n == null) return; const v = n.trim(); if (!v || (dd && v === dd.title)) delete it.title; else it.title = v; return A.commit(); }
      case 'pDel': { const I = items(), i = I.findIndex(x => x.id === d.kid); if (i >= 0){ I.splice(i, 1); A.commit(); } return; }
    }
  }
  // envía el cuadro actual del análisis a una pestaña de la app (A.targets / A.sendTo, opcionales): se guarda como vista si aún no lo está
  async function sendView(target){
    const u = U(), P = cfg(), V = S().views; let cur = V.find(x => x.id === u.pvViewId);
    if (!cur){ const name = ((await A.prompt(L('Nombre de la vista:', 'View name:'), `${L('Vista', 'View')} ${V.length + 1}`)) || '').trim(); if (!name) return; cur = {id:uid(), name, cfg:null}; V.push(cur); u.pvViewId = cur.id; A.saveUi(); }
    if (JSON.stringify(pvNorm(cur.cfg)) !== JSON.stringify(P)) cur.cfg = JSON.parse(JSON.stringify(P));
    A.sendTo(target, {id:uid(), k:'view', ref:cur.id, w:6, show:'table'}, cur);
    A.commit();
  }
  function onChange(ev){
    const t = ev.target, d = t.dataset; if (d && d.kitfq){ ev.stopImmediatePropagation(); return; } if (A.aiBarEvent && t.closest && t.closest('[data-ai-bar]')){ A.aiBarEvent(t); return; }
    if (d && (d.aithink != null || d.aiq != null || d.aisel != null || d.aidest != null || d.aicmt != null)){ ev.stopImmediatePropagation(); const u = U(), st = AIST();
      if (d.aithink != null){ u.pvAiThink = t.checked; A.saveUi(); return; }
      if (d.aiq != null){ const x = st.ask && st.ask[+d.aiq]; if (x) x.a = t.value; const tx = A.root.querySelector(`[data-aiqt="${+d.aiq}"]`); if (tx) tx.value = ''; A.saveUi(); return; }
      if (d.aisel != null){ st.sel = st.sel || []; st.sel[+d.aisel] = t.checked; return done(); }
      if (d.aidest != null){ st.dest = t.value; return done(); }
      if (d.aicmt != null){ st.withNote = t.checked; A.saveUi(); return; } }
    if (!d || !d.kitf) return; ev.stopImmediatePropagation();
    const u = U(), v = t.value;
    if (d.kitf === 'show' && d.kid){ const it = itemById(d.kid); if (it){ it.show = v; A.commit(); } return; }
    if (d.kitf === 'src'){ const P = cfg(); P.src = v; P.fsel = {}; P.flt = {}; P.cmp = null; U().pvOpen = null; return done(); }
    if (d.kitf === 'show'){ if (!v) return; const P = cfg(); P.vals.forEach(x => { if (v === 'val') delete x.show; else x.show = v; }); P.show = 'val'; return done(); }
    if (d.kitf === 'vshow'){ const x = cfg().vals[+d.i]; if (x){ if (v === 'val') delete x.show; else x.show = v; } return done(); }
    if (d.kitf === 'sub' || d.kitf === 'heat'){ cfg()[d.kitf] = t.checked; return done(); }
    if (d.kitf === 'foldLv'){ cfg().fold = v === '' ? null : {d:+v, o:[]}; return done(); }
    if (d.kitf === 'cmpOn'){ const P = cfg(), k = P.cols.find(k => dgran(k)); P.cmp = t.checked && k ? {k, a:'', b:''} : null; return done(); }
    if (d.kitf === 'cmpK' || d.kitf === 'cmpA' || d.kitf === 'cmpB'){ const P = cfg(); if (!P.cmp) return; if (d.kitf === 'cmpK') P.cmp = {k:v, a:'', b:''}; else P.cmp[d.kitf === 'cmpA' ? 'a' : 'b'] = v; return done(); }
    if (['flbl', 'flblt', 'fvop', 'fvm', 'fva', 'fvb', 'fvn'].includes(d.kitf)){ const P = cfg(), F = P.flt[d.k] || (P.flt[d.k] = {});
      if (d.kitf === 'flbl'){ if (v) F.lbl = {op:v, txt:(F.lbl || {}).txt || ''}; else delete F.lbl; }
      else if (d.kitf === 'flblt') F.lbl = {op:(F.lbl || {}).op || 'has', txt:v};
      else if (d.kitf === 'fvop'){ if (v) F.val = Object.assign({m:(P.vals[0] || {}).m || (measOf()[0] || [])[0]}, F.val, {op:v}); else delete F.val; }
      else if (F.val){ const key = d.kitf.slice(2); F.val[key] = key === 'm' ? v : key === 'n' ? Math.max(1, Math.floor(+v || 10)) : numIn(v); }
      return done(); }
    if (d.kitf === 'pgrp' || d.kitf === 'pfrom' || d.kitf === 'pto'){ const P = cfg(), k = d.k, pr = P.per[k] || (P.per[k] = {});
      if (d.kitf === 'pgrp'){ if (v) pr.grp = v; else delete pr.grp; setSel(P, k, null); if (P.cmp && P.cmp.k === k){ P.cmp.a = ''; P.cmp.b = ''; } }
      else { delete pr.rel; pr[d.kitf === 'pfrom' ? 'from' : 'to'] = v; }
      return done(); }
    if (d.kitf === 'sort'){ const P = cfg(); P.sort = v === 'label' ? {by:'label', i:0, dir:'asc'} : v.startsWith('val:') ? {by:'val', i:+v.slice(4), dir:'asc'} : null; return done(); }
    if (d.kitf === 'sortdir'){ const P = cfg(); if (P.sort) P.sort.dir = v; return done(); }
    if (d.kitf === 'top'){ cfg().top = Math.min(1000, Math.max(0, Math.floor(Number(v) || 0))); return done(); }
    if (d.kitf === 'rest'){ cfg().rest = t.checked; return done(); }
    if (d.kitf === 'agg'){ const x = cfg().vals[+d.i]; if (x) x.agg = v; return done(); }
    if (d.kitf === 'pvSend'){ t.value = ''; if (v && A.sendTo) sendView(v); return; }
    if (d.kitf === 'view'){ const x = S().views.find(x => x.id === v); u.pvViewId = x ? x.id : null; if (x) u.pv = pvNorm(JSON.parse(JSON.stringify(x.cfg))); u.pvOpen = null; return done(); }
    if (d.kitf === 'fv'){ const P = cfg(), k = d.k, vals = fvals(P, k), cur = getSel(P, k);
      let sel = Array.isArray(cur) ? [...cur] : vals.slice(); if (t.checked){ if (!sel.includes(d.v)) sel.push(d.v); } else sel = sel.filter(x => x !== d.v);
      setSel(P, k, vals.every(x => sel.includes(x)) ? null : sel); return done(); }
  }
  function onEdit(ev){ const t=ev.target,d=t.dataset||{}; if(!d.kedit)return; ev.stopImmediatePropagation(); const it=itemById(d.kid); if(!it)return;
    if(d.kedit==='text'){ it.text=t.value; it.edited=true; it.h=defH(it); settle(items(),it); } else { it.title=t.value; it.edited=true; }
    if(pDown) pendC=true; else A.commit(); }
  let pDown=false, pendC=false;   // si el foco sale de la nota pulsando un botón, se repinta tras el clic para no perderlo
  window.addEventListener('pointerdown', () => { pDown=true; }, true);
  window.addEventListener('pointerup', () => { pDown=false; if(pendC){ pendC=false; setTimeout(() => A.commit(), 0); } }, true);
  // abrir el análisis sobre un origen concreto (p. ej. un EAC)
  K.openSource = src => { const u = U(); u.pv = pvNorm(Object.assign(cfg(), {src, fsel:{}})); u.pvViewId = null; A.saveUi(); };
  let mv = null;
  K.attach = () => {
    const R = A.root; if (R.__kit) return; R.__kit = true;
    window.addEventListener('resize', () => { clearTimeout(K._rz); K._rz = setTimeout(() => { const el = R.querySelector('.kfree'); if (el && el.clientWidth && Math.abs(el.clientWidth - K.lastW) > 30){ K.lastW = el.clientWidth; A.render(); } }, 150); });
    R.addEventListener('click', onClick, true);
    R.addEventListener('change', onChange, true);
    R.addEventListener('change', onEdit, true);
    R.addEventListener('dblclick', ev => { const td = ev.target.closest && ev.target.closest('td[data-dc]'); if (!td || !R.contains(td)) return; ev.preventDefault(); try{ getSelection().removeAllRanges(); }catch(e){} const [r, c] = td.dataset.dc.split(':'); pvDetail(r, +c); }, true);
    R.addEventListener('input', ev => { const t = ev.target; if (!t.matches) return; if (t.matches('[data-ai-ask]')) AIST().q = t.value;
      else if (t.matches('[data-aitab]')) AIST().tab = t.value;
      else if (t.matches('[data-aiqt]')){ const st = AIST(), x = st.ask && st.ask[+t.dataset.aiqt]; if (!x) return; if (t.value.trim()){ x.a = t.value; A.root.querySelectorAll(`[data-aiq="${+t.dataset.aiqt}"]`).forEach(r => r.checked = false); } else if (!x.options.includes(x.a)) x.a = ''; } }, true);
    R.addEventListener('keydown', ev => { if(ev.target.matches&&ev.target.matches('[data-ai-ask]')&&ev.key==='Enter'){ev.preventDefault();ev.stopImmediatePropagation();pvAiRun();} }, true);
    R.addEventListener('input', ev => { const t = ev.target; if (!t.dataset || !t.dataset.kitfq) return; ev.stopImmediatePropagation(); const q = norm(t.value); U().pvFq = t.value; const box = t.closest('.pvfilter'); if (box) box.querySelectorAll('.pvfvals label').forEach(l => { l.hidden = !!q && !String(l.dataset.t || '').includes(q); }); }, true);
    R.addEventListener('input', ev => { const t = ev.target; if (t.dataset && t.dataset.kitq){ ev.stopImmediatePropagation(); clearTimeout(t._t); t._t = setTimeout(() => { cfg().q = t.value; done(); setTimeout(() => { const el = R.querySelector('[data-kitq]'); if (el){ el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }, 0); }, 280); } }, true);
    // arrastrar campos del análisis y tarjetas del panel
    R.addEventListener('dragstart', ev => {
      const c = ev.target.closest && ev.target.closest('[data-drag]'); if (c){ ev.dataTransfer.setData('text/plain', c.dataset.drag); ev.dataTransfer.effectAllowed = 'move'; } }, true);
    R.addEventListener('dragover', ev => {
      const z = ev.target.closest && ev.target.closest('[data-zone]'); if (!z) return; ev.preventDefault(); R.querySelectorAll('.dropon').forEach(e => e !== z && e.classList.remove('dropon')); z.classList.add('dropon'); }, true);
    R.addEventListener('dragleave', ev => { const z = ev.target.closest && ev.target.closest('[data-zone]'); if (z && !z.contains(ev.relatedTarget)) z.classList.remove('dropon'); }, true);
    R.addEventListener('drop', ev => {
      const z = ev.target.closest && ev.target.closest('[data-zone]'); if (!z) return; ev.preventDefault(); ev.stopImmediatePropagation(); z.classList.remove('dropon');
      const src = ev.dataTransfer.getData('text/plain'); if (!src || src.startsWith('kit:')) return; const before = ev.target.closest('[data-i]');
      pvMove(src, z.dataset.zone, before && z.contains(before) ? +before.dataset.i : null); }, true);
    // mover (título) y redimensionar (bordes) con el ratón; al soltar, la tarjeta se ajusta a la rejilla de 12 columnas y a los bordes de las demás
    R.addEventListener('pointerdown', ev => {
      const h = ev.target.closest && (ev.target.closest('[data-kres]') || ev.target.closest('[data-kmove]')); if (!h || ev.button !== 0) return;
      if (ev.target.closest('input,textarea,select,button')) return;
      if (h.dataset.kmove && ev.target.closest('.kc-tools')) return;
      const card = h.closest('.kc'), box = card.parentElement, it = itemById(card.dataset.kid); if (!it) return;
      ev.preventDefault(); ev.stopImmediatePropagation();
      const BW = box.clientWidth, step = (BW + GAP) / 12, ghost = document.createElement('div'); ghost.className = 'kc-ghost'; box.appendChild(ghost);
      mv = {it, card, box, step, BW, mode:h.dataset.kres || 'move', sx:ev.clientX, sy:ev.clientY, x0:it.x * step, y0:it.y, w0:it.w, h0:it.h, ghost, tgt:{x:it.x, y:it.y, w:it.w, h:it.h}};
      try{ getSelection().removeAllRanges(); }catch(e){} document.body.classList.add('kit-dragging'); card.classList.add('kc-moving'); h.setPointerCapture(ev.pointerId); place(mv.tgt); }, true);
    const others = () => items().filter(i => i !== mv.it);
    const snapY = (y, hh) => { let best = null, bd = 26; const C = [0]; others().forEach(o => C.push(o.y, o.y + o.h + GAP, o.y + o.h - hh, o.y - hh - GAP)); C.forEach(c => { const dd = Math.abs(c - y); if (c >= 0 && dd < bd){ bd = dd; best = c; } }); return best != null ? best : Math.max(0, Math.round(y / 8) * 8); };
    const snapH = (y, hh) => { let best = null, bd = 22; others().forEach(o => [o.y + o.h - y, o.h].forEach(c => { const dd = Math.abs(c - hh); if (c >= 110 && dd < bd){ bd = dd; best = c; } })); return best != null ? best : Math.max(110, Math.round(hh / 8) * 8); };
    function place(t){ const g = mv.ghost; g.style.left = `${t.x * mv.step}px`; g.style.width = `${t.w * mv.step - GAP}px`; g.style.top = `${t.y}px`; g.style.height = `${t.h}px`;
      const need = Math.max(...items().map(i => i === mv.it ? 0 : i.y + i.h), t.y + t.h) + 24; if (need > mv.box.clientHeight) mv.box.style.height = need + 'px'; }
    R.addEventListener('pointermove', ev => { if (!mv) return; const dx = ev.clientX - mv.sx, dy = ev.clientY - mv.sy, t = mv.tgt, c = mv.card;
      if (mv.mode === 'move'){ c.style.transform = `translate(${dx}px, ${dy}px)`; t.x = Math.max(0, Math.min(12 - mv.w0, Math.round((mv.x0 + dx) / mv.step))); t.y = snapY(mv.y0 + dy, mv.h0); }
      else { if (mv.mode.includes('w')){ t.w = Math.max(2, Math.min(12 - mv.it.x, Math.round((mv.w0 * mv.step + dx) / mv.step))); c.style.width = `${Math.max(120, mv.w0 * mv.step - GAP + dx)}px`; }
        if (mv.mode.includes('h')){ t.h = snapH(mv.it.y, mv.h0 + dy); c.style.height = `${Math.max(100, mv.h0 + dy)}px`; } }
      place(t); }, true);
    const end = () => { if (!mv) return; const m = mv; mv = null; document.body.classList.remove('kit-dragging'); m.ghost.remove(); m.card.classList.remove('kc-moving'); m.card.style.transform = '';
      const t = m.tgt, it = m.it; if (t.x === it.x && t.y === it.y && t.w === it.w && t.h === it.h){ A.render(); return; }
      Object.assign(it, t); if (m.mode !== 'move') delete it.rs; settle(items(), it); A.commit(); };
    R.addEventListener('pointerup', end, true); R.addEventListener('pointercancel', end, true);
  };
  K.css = `.kit-scope .tag{font-size:12px;color:var(--muted)}.kit-scope .sp{flex:1}.kit-scope .ehead{display:flex;align-items:center;gap:10px;flex-wrap:wrap;justify-content:flex-start}
.kit-scope .row{display:flex;gap:8px;align-items:center}.kit-scope .tw{overflow:auto;border:1px solid var(--line);border-radius:4px;background:var(--panel)}.kit-scope .tw.tall{max-height:calc(100vh - 280px)}
.kit-scope table{border-collapse:separate;border-spacing:0;width:100%;font-variant-numeric:tabular-nums}.kit-scope th,.kit-scope td{white-space:nowrap;padding:4px 8px;border-bottom:1px solid var(--sec);text-align:left;background:var(--panel)}
.kit-scope th.num,.kit-scope td.num{text-align:right}.kit-scope thead th{position:sticky;top:0;z-index:2;background:var(--head);font-weight:600;color:var(--muted);font-size:12.5px}
.kit-scope tfoot td{position:sticky;bottom:0;background:var(--total);font-weight:600;border-top:1px solid var(--line2)}
.kit-scope select.cell,.kit-scope input.cell{font:inherit;color:var(--ink);background:var(--input);border:1px solid var(--line2);border-radius:4px;padding:4px 6px}
.kit-scope button.ghost{border-color:transparent;background:transparent;color:var(--muted);padding:3px 7px}.kit-scope button.ghost:hover{color:var(--ink);background:var(--hover)}
.kit-scope .badge.manual{background:var(--warn-soft);color:var(--warn)}.kit-scope .empty{padding:40px;text-align:center;color:var(--muted)}
.kpanel-bar{display:flex;flex-wrap:wrap;gap:8px 10px;align-items:center;margin-bottom:12px}
.kfree{position:relative;margin-bottom:16px}.kit-dragging,.kit-dragging *{user-select:none!important;-webkit-user-select:none!important}
.kc{position:absolute;box-sizing:border-box;overflow:hidden;background:var(--panel);border:1px solid var(--line);border-radius:6px;box-shadow:0 1px 2px rgba(0,0,0,.06);min-width:0;display:flex;flex-direction:column}
.kc-h{display:flex;align-items:flex-start;gap:8px;padding:10px 12px 8px;border-bottom:1px solid var(--line);cursor:grab;user-select:none;touch-action:none;flex:none}
.kc-h:active{cursor:grabbing}.kc-grip{color:var(--muted);opacity:.45;font-size:12px;line-height:20px;letter-spacing:-2px}
.kc-ti{flex:1;min-width:0}.kc-ti b{display:block;font-size:13.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.kc-ti span{display:block;font-size:11.5px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.kc-tools{display:flex;gap:2px;align-items:center;opacity:.35;transition:opacity .15s}.kc:hover .kc-tools{opacity:1}
.kc-tools select.cell{width:auto;padding:2px 4px;font-size:12px;min-width:0}.kc-tools button.ghost{padding:2px 6px}
.kc-k .kc-tools{position:absolute;right:6px;top:6px;background:var(--panel);border-radius:4px;opacity:0}.kc-k:hover .kc-tools{opacity:1}.kc-k .kc-ti b{white-space:normal;overflow:visible}
.kc-b{padding:10px 12px 12px;min-width:0;flex:1;min-height:0;overflow:auto}.kc-chart .kc-b{overflow:hidden;display:flex;align-items:center;justify-content:center}.kc-chart .kc-svg{width:100%;height:100%}
.kc-ntext{display:block;width:100%;height:100%;min-height:80px;resize:none;box-sizing:border-box;border:0;outline:0;background:transparent;color:var(--ink);font-family:inherit;font-size:13px;line-height:1.5;white-space:pre-wrap;padding:2px}.kc-note-title{width:100%;font-family:inherit;font-size:13.5px;font-weight:600;color:var(--ink);border:0;background:transparent;outline:0;padding:0}.kp-note{line-height:1.55;white-space:pre-wrap;color:#1F2937}.kp-note>div{margin:0 0 .32em}
.kc-tools .kc-wbtn{font-size:15px;line-height:1}.kc-k .kc-b{padding-top:6px}
.kc-svg{width:100%;height:auto;display:block}
.kc-tw{border:0}.kc-t th,.kc-t td{padding:5px 10px}
.kc-kpi .v{font-size:26px;font-weight:600;font-variant-numeric:tabular-nums;color:var(--ink)}.kc-kpi .v.pos{color:var(--pos)}.kc-kpi .v.neg{color:var(--neg)}
.kc-kpi .s{color:var(--muted);font-size:12px;margin-top:2px}.kc-cols{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:8px;margin-top:8px}
.kc-cols .l{font-size:11px;color:var(--muted)}.kc-cols .cv{font-weight:600;font-variant-numeric:tabular-nums}
.kc-bar{height:6px;border-radius:3px;background:var(--sec);margin-top:8px;overflow:hidden}.kc-bar i{display:block;height:100%;background:var(--accent);border-radius:3px}
.kc-rs{position:absolute;top:44px;bottom:12px;right:0;width:10px;cursor:ew-resize;touch-action:none}.kc-rb{position:absolute;left:12px;right:12px;bottom:0;height:10px;cursor:ns-resize;touch-action:none}
.kc-rc{position:absolute;right:0;bottom:0;width:16px;height:16px;cursor:nwse-resize;touch-action:none;background:linear-gradient(135deg,transparent 55%,var(--line2) 55%,var(--line2) 62%,transparent 62%,transparent 72%,var(--line2) 72%,var(--line2) 79%,transparent 79%)}
.kc-rs:hover,.kc-rb:hover{background:color-mix(in srgb,var(--accent) 30%,transparent)}
.kc-moving{z-index:20;opacity:.88;box-shadow:0 12px 30px rgba(0,0,0,.22);transition:none}.kc-ghost{position:absolute;border:2px dashed var(--accent);border-radius:6px;background:color-mix(in srgb,var(--accent) 8%,transparent);pointer-events:none;z-index:5}
@media (max-width:900px){.kfree{height:auto!important}.kc{position:relative;left:0!important;top:0!important;width:100%!important;margin-bottom:12px}}
.kit-back{position:fixed;inset:0;background:rgba(0,0,0,.35);z-index:150;display:flex;align-items:flex-start;justify-content:center;padding:60px 20px;overflow:auto}
.kit-modal{background:var(--panel);color:var(--ink);border-radius:6px;box-shadow:0 20px 50px rgba(0,0,0,.25);width:min(820px,100%);padding:18px 20px}
.kit-modal .mhead{display:flex;align-items:center;gap:10px;margin:-18px -20px 14px;padding:12px 20px;border-bottom:1px solid var(--line)}.kit-modal .mhead h2{margin:0;font-size:16px}.kit-modal .sp{flex:1}
.kadd{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:6px 16px}
.pvctl{display:flex;flex-wrap:wrap;gap:8px 16px;align-items:center;margin-top:10px}.pvctl label{display:flex;align-items:center;gap:6px;color:var(--muted);font-size:12px}
table.pvt td,table.pvt th{padding:5px 10px}table.pvt th.cgh{text-align:center}table.pvt .bl{border-left:1px solid var(--line2)}table.pvt tr.grp td,table.dtbl tr.grp td{background:var(--total);font-weight:600}table.dtbl tr.tot td{background:var(--total);font-weight:600}
.pvcfg{border:1px solid var(--line);border-radius:4px;margin-top:12px;padding:0 10px 10px}.pvbar{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:9px 2px 0;cursor:pointer;user-select:none}
.pvbar:hover b{color:var(--accent)}.pvcaret{display:inline-block;width:14px;color:var(--muted)}.pvsum{display:flex;flex-wrap:wrap;gap:4px 16px;font-size:12px}
.pvwrap{display:grid;grid-template-columns:minmax(260px,340px) 1fr;gap:12px;margin-top:10px}@media (max-width:1000px){.pvwrap{grid-template-columns:1fr}}
.pvfields,.pvzone{border:1px solid var(--line);border-radius:4px;padding:8px 10px;background:var(--input)}.pvzones{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.pvzh{font-size:11px;text-transform:uppercase;letter-spacing:.04em;color:var(--muted);font-weight:600;margin-bottom:6px}.pvzb,.pvlist{display:flex;flex-wrap:wrap;gap:6px;min-height:30px;align-content:flex-start}
.pvzone.dropon,.pvfields.dropon{border-color:var(--accent);background:var(--accent-soft)}
.pvchip{display:inline-flex;align-items:center;gap:5px;border:1px solid var(--line2);background:var(--panel);border-radius:4px;padding:3px 8px;font-size:12px;cursor:grab;user-select:none}
.pvchip:hover{border-color:var(--accent)}.pvchip.used{opacity:.45}.pvchip.val{background:var(--pos-soft);border-color:var(--pos)}.pvchip.filtered{background:var(--warn-soft);border-color:var(--warn)}
.pvchip a{color:inherit;text-decoration:none}.pvchip select{font:inherit;font-size:11.5px;border:0;background:transparent;color:var(--ink);padding:0}
.pvchip .x{border:0;background:transparent;padding:0 2px;color:var(--muted);font-size:14px;line-height:1}.pvchip .x:hover{color:var(--neg)}
.pvfilter{border:1px solid var(--warn);border-radius:4px;padding:10px;margin-top:10px;background:var(--panel)}.pvfvals{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:4px 14px;max-height:220px;overflow:auto}.pvfvals label[hidden]{display:none}
.pvfsec{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;padding:7px 0;border-top:1px solid var(--line);font-size:12.5px}.pvfsec>b{min-width:74px;font-size:11px;text-transform:uppercase;letter-spacing:.04em;color:var(--muted)}.pvfsec label{display:flex;align-items:center;gap:5px;color:var(--muted)}.pvfsec select.cell,.pvfsec input.cell{width:auto;flex:none;min-width:0}.pvfsec input.cell{min-width:90px}
.pvfsec .seg{display:inline-flex;border:1px solid var(--line2);border-radius:4px;overflow:hidden}.pvfsec .seg button{border:0;border-right:1px solid var(--line2);border-radius:0;background:var(--panel);padding:3px 8px;font-size:12px}.pvfsec .seg button:last-child{border-right:0}.pvfsec .seg button.on{background:var(--accent);color:#fff}
.pvchip.open{outline:2px solid var(--accent)}.pvchip .pvg{font-size:10.5px;color:var(--muted);border:1px solid var(--line2);border-radius:3px;padding:0 3px}.pvchip select.pvshow{max-width:118px;color:var(--muted)}.pvchip select.pvshow.on{color:var(--accent);font-weight:600}.pvcf{font-style:italic;font-weight:700;color:var(--accent)}
.pvcfbtn{margin-top:8px;font-size:12px}.pvAiThink{white-space:nowrap}.pvAiSteps{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-top:8px;font-size:12.5px}.pvAiSteps span{color:var(--muted)}.pvAiSteps span.on{color:var(--accent);font-weight:600}.pvAiSteps span.done{color:var(--pos)}.pvAiSteps i{color:var(--muted);font-style:normal}
.pvAiSpin{display:inline-block;width:12px;height:12px;border:2px solid var(--line2);border-top-color:var(--accent);border-radius:50%;animation:pvspin .8s linear infinite}@keyframes pvspin{to{transform:rotate(360deg)}}
.pvAiQ,.pvAiPlan{margin-top:8px;padding:10px 12px;border:1px solid var(--line);border-radius:6px;background:var(--panel)}.pvAiQ>.row,.pvAiPlan>.row{margin-top:8px;gap:8px}.pvAiQi{margin:8px 0;padding-left:8px;border-left:3px solid var(--accent)}.pvAiQi .row{gap:12px;margin-top:4px}
table.pvAiP{width:100%;border-collapse:collapse}table.pvAiP>tbody>tr>td{padding:5px 6px;border-bottom:1px solid var(--line);vertical-align:top;white-space:normal}.pvAiWarn{color:var(--warn);font-weight:600}.pvAiFix{color:var(--pos)}
tr.pvAiPeek .tw{max-height:260px;margin:2px 0 6px}tr.pvAiPeek td td,tr.pvAiPeek td th{font-size:12px;padding:3px 8px}.pvAiCmt{margin-top:8px}.pvAiCmt>div{white-space:pre-wrap;font-size:12.5px;line-height:1.5;padding:6px 8px;border-left:3px solid var(--line2);margin-top:4px}a.pvfold{display:inline-block;width:18px;color:var(--accent);text-decoration:none;font-size:13px;line-height:1}a.pvfold:hover{color:var(--accent)}.pvfoldc button{font-size:12px;padding:3px 8px}.pvhelp{margin:8px 2px 0;line-height:1.45}table.pvt td.pvneg{color:var(--neg)}
.kcf-form{display:flex;flex-wrap:wrap;gap:8px 12px;align-items:flex-end}.kcf-form label{display:flex;flex-direction:column;gap:3px;font-size:12px;color:var(--muted)}.kcf-form .kcf-f{flex:1;min-width:260px}.kcf-form .kcf-f input{width:100%;box-sizing:border-box}
.krules td{padding:4px 6px}.krsw{display:inline-block;width:14px;height:14px;border:1px solid;border-radius:3px;vertical-align:middle}button.pvrules-on{border-color:var(--accent);color:var(--accent)}
.kit-modal.kdt-modal{width:min(1200px,100%)}.kdt-tw{max-height:calc(100vh - 260px)}.kdt td,.kdt th{padding:4px 8px}table.pvt td[data-dc]{cursor:cell}
.kit-modal .pvlist button.pvchip{cursor:pointer}.kcf-t{width:100%;margin-top:4px}.kcf-t td{padding:5px 6px;border-bottom:1px solid var(--line);vertical-align:middle}.kcf-t tr.on td{background:var(--accent-soft)}.kit-modal .alert{margin-top:8px}`;
  // estilos del kit una sola vez
  if (!document.getElementById('kit-css')){ const st = document.createElement('style'); st.id = 'kit-css'; st.textContent = K.css; document.head.appendChild(st); }
  return K;
}
/* @@kit-end */
