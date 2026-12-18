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
  const S = () => { const s = A.store(); if (!Array.isArray(s.views)) s.views = []; if (!s.panel || typeof s.panel !== 'object') s.panel = {}; if (!Array.isArray(s.panel.items)) s.panel.items = null; return s; };
  const U = () => A.ui();
  const fmtv = (v, f) => v == null || v === '' ? '—' : typeof v === 'string' ? v : f === 'pct' ? (v * 100).toLocaleString(A.loc(), {minimumFractionDigits:1, maximumFractionDigits:1}) + ' %' : f === 'num' ? A.fmtN(v, 0) : A.fmt(v);
  K.uid = uid;

  /* ======================= análisis: tabla dinámica ======================= */
  const PV_AGG = () => [['sum', L('Suma', 'Sum')], ['avg', L('Media', 'Average')], ['min', L('Mín.', 'Min.')], ['max', L('Máx.', 'Max.')], ['cnt', L('Recuento', 'Count')]];
  let activeSrc = '';
  let pvAiBusy = false;
  const dimsOf = () => A.sourceAware ? A.dims(activeSrc) : A.dims(), measOf = () => A.sourceAware ? A.meas(activeSrc) : A.meas();
  const dim = k => dimsOf().find(d => d[0] === k), mea = k => measOf().find(m => m[0] === k);
  const lab = (k, v) => v === '' || v == null ? L('(vacío)', '(empty)') : isMon(v) ? monLab(v) : String(v);
  const valName = v => `${(PV_AGG().find(a => a[0] === v.agg) || [0, L('Suma', 'Sum')])[1]} ${L('de', 'of')} ${(mea(v.m) || [0, ''])[1]}`;
  const cmp = k => { const d = dim(k); return d && typeof d[3] === 'function' ? d[3] : natCmp; };
  function agg(a0, ag){ const a = a0.filter(v => v != null && !isNaN(v)); if (ag === 'cnt') return a0.length; if (!a.length) return null;
    if (ag === 'avg') return a.reduce((s, v) => s + v, 0) / a.length; if (ag === 'min') return Math.min(...a); if (ag === 'max') return Math.max(...a); return a.reduce((s, v) => s + v, 0); }
  function pvNorm(P){
    P = Object.assign({src:'', rows:[], cols:[], vals:[], fz:[], fsel:{}, show:'val', heat:true, sub:true, q:'', sort:null, top:0, rest:false}, A.defView(), P || {});
    if (P.src && !A.sources().some(s => s.id === P.src)) P.src = '';
    activeSrc = P.src;
    ['rows', 'cols', 'fz'].forEach(z => P[z] = (P[z] || []).filter(dim)); P.vals = (P.vals || []).filter(v => mea(v.m)); if (!P.fsel || typeof P.fsel !== 'object') P.fsel = {};
    if (P.sort && (!['label', 'val'].includes(P.sort.by) || P.sort.by === 'val' && (!Number.isInteger(P.sort.i) || P.sort.i < 0 || P.sort.i >= P.vals.length) || !['asc', 'desc'].includes(P.sort.dir))) P.sort = null;
    else if (P.sort) P.sort = {by:P.sort.by, i:P.sort.by === 'val' ? P.sort.i : 0, dir:P.sort.dir};
    else P.sort = null;
    P.top = Math.min(1000, Math.max(0, Math.floor(Number(P.top) || 0))); P.rest = !!P.rest;
    return P;
  }
  K.pvNorm = pvNorm;
  const pvAimock = () => String(location.search || '').includes('aimock');
  function pvAiSchema(src){
    const ss = A.sources(), s=ss.find(x=>x.id===src)||ss[0]||{id:'',label:''}, ds=A.sourceAware?A.dims(s.id):A.dims(), ms=A.sourceAware?A.meas(s.id):A.meas(), rr=rowsOf(s.id);
    return {sources:ss.map(x=>({id:x.id,label:x.label})),dims:ds.map(d=>({id:d[0],label:d[1],values:[...new Set(rr.map(o=>String(d[2](o))))].sort(typeof d[3]==='function'?d[3]:natCmp).slice(0,40).map(v=>v.slice(0,60))})),meas:ms.map(m=>({id:m[0],label:m[1],fmt:typeof m[3]==='string'&&['pct','f4'].includes(m[3])?m[3]:m[3]&&m[3].fmt||'money'})),aggs:PV_AGG().map(a=>a[0]),charts:SHOW().map(a=>a[0]).filter(x=>x!=='table'),targets:A.targets?A.targets().map(t=>({id:t.id,name:t.name})):[],canCreateTab:!!A.newTarget};
  }
  K.pvAiSchema = pvAiSchema;
  function pvAiParse(text){ const s=String(text||''), a=s.indexOf('{'); if(a<0) throw new Error(L('La respuesta no contiene JSON.','The response contains no JSON.')); let q=false,e=false,n=0,b=-1;
    for(let i=a;i<s.length;i++){const c=s[i];if(q){if(e)e=false;else if(c==='\\')e=true;else if(c==='"')q=false;}else if(c==='"')q=true;else if(c==='{')n++;else if(c==='}'&&!--n){b=i+1;break;}} if(b<0)throw new Error(L('El JSON de la respuesta está incompleto.','The response JSON is incomplete.')); return JSON.parse(s.slice(a,b)); }
  function pvAiPrompt(){return L('Eres un asistente que configura una tabla dinámica de una app financiera. Responde SOLO con un objeto JSON sin texto alrededor y con este formato exacto: {"src":"<id fuente>","rows":["<id dimensión>"],"cols":["<id dimensión>"],"vals":[{"m":"<id medida>","agg":"sum|avg|min|max|cnt"}],"fz":["<id dimensión filtrable>"],"fsel":{"<id dimensión>":["<valor exacto de la lista>"]},"show":"val|pct","sort":{"by":"label|val","i":0,"dir":"asc|desc"}|null,"top":0,"rest":false,"chart":"<tipo>"|null,"send":"panel"|"<id destino>"|"new:<nombre>"|null,"name":"<título corto>","note":"<explicación breve, 1-2 frases>"}. Usa solo ids del esquema. fsel debe usar valores exactos listados y su dimensión también debe estar en fz. Si no entiendes o no se puede, devuelve rows/cols/vals vacíos y explícalo en note. No inventes cifras ni calcules.','You configure a financial app pivot table. Reply ONLY with one JSON object, no surrounding text, with exactly this format: {"src":"<source id>","rows":["<dimension id>"],"cols":["<dimension id>"],"vals":[{"m":"<measure id>","agg":"sum|avg|min|max|cnt"}],"fz":["<filter dimension id>"],"fsel":{"<dimension id>":["<exact listed value>"]},"show":"val|pct","sort":{"by":"label|val","i":0,"dir":"asc|desc"}|null,"top":0,"rest":false,"chart":"<type>"|null,"send":"panel"|"<target id>"|"new:<name>"|null,"name":"<short title>","note":"<brief explanation, 1-2 sentences>"}. Use only schema ids. fsel values must exactly match the listed values and the dimension must also be in fz. If you do not understand or cannot do it, return empty rows/cols/vals and explain in note. Never invent or calculate figures.');}
  async function pvAiApply(o){
    const u=U(), src=A.sources().some(s=>s.id===o.src)?o.src:(A.sources()[0]||{}).id||'', schema=pvAiSchema(src), ds=schema.dims, ms=schema.meas, dk=new Set(ds.map(x=>x.id)), mk=new Set(ms.map(x=>x.id)), bad={n:0}, uniq=(a,set,max)=>{const z=[];(Array.isArray(a)?a:[]).forEach(k=>{if(typeof k!=='string'||!set.has(k)||z.includes(k)||z.length>=max){bad.n++;return;}z.push(k);});return z;};if(o.src!==src)bad.n++;
    let rows=uniq(o.rows,dk,4), cols=uniq(o.cols,dk,2).filter(k=>{if(rows.includes(k)){bad.n++;return false;}return true;}), vals=[];(Array.isArray(o.vals)?o.vals:[]).forEach(v=>{if(!v||!mk.has(v.m)||vals.some(x=>x.m===v.m)||vals.length>=6){bad.n++;return;} vals.push({m:v.m,agg:schema.aggs.includes(v.agg)?v.agg:'sum'});if(!schema.aggs.includes(v.agg))bad.n++;});
    const fsel={}, validF=[];if(o.fsel&&typeof o.fsel==='object')Object.keys(o.fsel).forEach(k=>{const d=ds.find(x=>x.id===k), a=d&&Array.isArray(o.fsel[k])?o.fsel[k].filter(v=>d.values.includes(String(v))):[];if(!d||!a.length){bad.n++;return;}fsel[k]=[...new Set(a.map(String))];validF.push(k);});let fz=uniq(o.fz,dk,99);validF.forEach(k=>{if(!fz.includes(k))fz.push(k);});
    const pctOK0=vals.every(v=>v.agg==='sum'||v.agg==='cnt'), show=o.show==='pct'&&pctOK0?'pct':'val';if(o.show==='pct'&&!pctOK0)bad.n++;
    let sort=o.sort&&['label','val'].includes(o.sort.by)&&Number.isInteger(o.sort.i)&&o.sort.i>=0&&o.sort.i<(Array.isArray(o.vals)?o.vals.length:0)&&['asc','desc'].includes(o.sort.dir)?{by:o.sort.by,i:o.sort.i,dir:o.sort.dir}:null;if(sort&&sort.by==='val'){const requested=(Array.isArray(o.vals)?o.vals:[])[sort.i], i=vals.findIndex(v=>v.m===requested?.m);if(i<0)sort=null;else sort.i=i;}if(o.sort&&!sort)bad.n++;
    let chart=SHOW().some(x=>x[0]===o.chart)?o.chart:null;if(o.chart&&!chart)bad.n++;let send=o.send=== 'panel'||schema.targets.some(t=>t.id===o.send)?o.send:null;
    if(typeof o.send==='string'&&o.send.startsWith('new:')&&A.newTarget){send='new:'+o.send.slice(4).trim().slice(0,60);}else if(o.send&& !send)bad.n++;
    if(!rows.length&&!cols.length&&!vals.length){A.alert(L(`La IA no propuso una configuración utilizable.${o.note?' '+o.note:''}`,`AI did not provide a usable configuration.${o.note?' '+o.note:''}`));return;}
    const note=[String(o.note||''),bad.n?L(`Se ignoraron ${bad.n} elementos no válidos`,`Ignored ${bad.n} invalid items`):'',chart&&!send?L('Tipo de gráfico sugerido: ','Suggested chart type: ')+(SHOW().find(x=>x[0]===chart)||[])[1]:''].filter(Boolean).join(' ');
    let target=send;if(send&&send.startsWith('new:')){const nm=send.slice(4).trim()||L('Análisis IA','AI analysis');if(!await A.confirm(L(`¿Crear la pestaña «${nm}» y enviarle este cuadro?`,`Create tab “${nm}” and send this table to it?`)))return;target='new:'+nm;}
    const old=cfg();u.pvPrev={cfg:JSON.parse(JSON.stringify(old)),viewId:u.pvViewId||null};u.pv=pvNorm(Object.assign({},old,{src,rows,cols,vals,fz,fsel,show,sort,top:Math.round(Math.max(0,Math.min(1000,Number(o.top)||0))),rest:!!o.rest}));u.pvViewId=null;u.pvOpen=null;u.pvAi=u.pvAi||{};u.pvAi.note=note;delete u.pvAi.busy;u.pvChart=chart&&!send?chart:null;A.saveUi();A.render();
    if(send){const V=S().views,base=String(o.name||L('Vista IA','AI view')).trim()||L('Vista IA','AI view');let name=base,n=2;while(V.some(v=>v.name===name))name=base+' ('+n+++')';const cur={id:uid(),name,cfg:JSON.parse(JSON.stringify(u.pv))};V.push(cur);u.pvViewId=cur.id;const card={id:uid(),k:'view',ref:cur.id,w:6,show:chart||'table'};
      if(target==='panel'){const I=items(true);if(!I.some(i=>i.k==='view'&&i.ref===cur.id))I.push(card);}else{if(target.startsWith('new:'))target=A.newTarget(target.slice(4));A.sendTo(target,card,cur);}A.commit();A.toast(L(`Vista «${name}» aplicada y enviada`,`View “${name}” applied and sent`));}
  }
  async function pvAiRun(){const u=U(),st=u.pvAi||(u.pvAi={q:'',note:''}),q=String(st.q||'').trim();delete st.busy;if(!q||pvAiBusy)return;pvAiBusy=true;A.render();try{const P=cfg(),schema=pvAiSchema(P.src),user=JSON.stringify({request:q,schema,current:{src:P.src,rows:P.rows,cols:P.cols,vals:P.vals.map(v=>({m:v.m,agg:v.agg})),fz:P.fz,show:P.show,sort:P.sort,top:P.top,rest:P.rest}});let r;if(pvAimock()){const d=schema.dims,m=schema.meas;r={text:JSON.stringify({src:P.src,rows:d.slice(0,1).map(x=>x.id),cols:d.slice(1,2).map(x=>x.id),vals:m.slice(0,1).map(x=>({m:x.id,agg:'sum'})),fz:[],fsel:{},show:'val',sort:{by:'val',i:0,dir:'desc'},top:5,rest:true,chart:'bar',send:null,name:'Vista IA (ejemplo)',note:'Configuración de ejemplo (modo aimock).'})};}else{if(!A.aiAsk)return; r=await A.aiAsk(pvAiPrompt(),user);}if(r===null)return;await pvAiApply(pvAiParse(r.text));}catch(e){A.alert(e&&e.message||String(e));}finally{pvAiBusy=false;delete st.busy;A.saveUi();A.render();}}
  const cfg = () => { const u = U(); u.pv = pvNorm(u.pv); return u.pv; };
  const zone = (P, z) => z === 'rows' ? P.rows : z === 'cols' ? P.cols : z === 'fz' ? P.fz : P.vals;
  const pass = (P, o, skip) => P.fz.every(k => { const al = P.fsel[k]; return k === skip || !Array.isArray(al) || al.includes(String(dim(k)[2](o))); });
  const qok = (P, o) => { const q = norm(P.q); return !q || norm(dimsOf().slice(0, 6).map(d => d[2](o)).join(' ')).includes(q); };
  const rowsOf = src => A.rows(src) || [];
  const srcLabel = src => (A.sources().find(s => s.id === src) || A.sources()[0] || {label:''}).label;
  K.srcLabel = srcLabel;
  function compute(P){
    activeSrc = P.src;
      const data = rowsOf(P.src).filter(o => qok(P, o) && pass(P, o)), R = P.rows, C = P.cols, V = P.vals, SEP = '\u0001', cell = new Map(), orig = V.some(v => { const m = mea(v.m); return m && m[3] && typeof m[3] === 'object' && typeof m[3].calc === 'function'; }) ? new Map() : null, rowT = new Map(), colT = new Map();
    data.forEach(o => { const rk = R.map(k => String(dim(k)[2](o) ?? '')), ck = C.map(k => String(dim(k)[2](o) ?? '')), vs = V.map(v => { const m = mea(v.m); return m ? m[2](o) : null; });
      rowT.set(rk.join(SEP), rk); colT.set(ck.join(SEP), ck);
      for (let i = 0; i <= rk.length; i++) for (let j = 0; j <= ck.length; j++){ const key = `${i}\u0002${j}\u0002${rk.slice(0, i).join(SEP)}\u0002${ck.slice(0, j).join(SEP)}`;
        let a = cell.get(key); if (!a){ a = V.map(() => []); cell.set(key, a); } vs.forEach((v, n) => a[n].push(v)); if (orig){ let os = orig.get(key); if (!os){ os = []; orig.set(key, os); } os.push(o); } } });
    const sortT = (m, keys) => { const cs = keys.map(cmp); return [...m.values()].sort((a, b) => { for (let i = 0; i < keys.length; i++){ const r = cs[i](a[i], b[i]); if (r) return r; } return 0; }); };
    const val = (rp, cp, n) => { const a = cell.get(`${rp.length}\u0002${cp.length}\u0002${rp.join(SEP)}\u0002${cp.join(SEP)}`); if (!a) return null; const m = mea(V[n].m); if (!m) return null; const calc = m[3] && typeof m[3] === 'object' && m[3].calc;
      return calc ? calc(k => { const z = V.findIndex(v => v.m === k); if (z >= 0) return agg(a[z], 'sum'); const os = orig && orig.get(`${rp.length}\u0002${cp.length}\u0002${rp.join(SEP)}\u0002${cp.join(SEP)}`), mk = mea(k); return os && mk ? agg(os.map(o => mk[2](o)), 'sum') : null; }) : agg(a[n], V[n].agg); };
    const naturalRows = sortT(rowT, R), restKey = '\u0000REST', orderRows = rows => {
      if (!R.length || !P.sort) return rows;
      return rows.slice().sort((a, b) => { let d;
        if (P.sort.by === 'label') d = cmp(R[0])(a[0], b[0]);
        else { const x = val([a[0]], [], P.sort.i), y = val([b[0]], [], P.sort.i); d = x == null ? y == null ? 0 : 1 : y == null ? -1 : x < y ? -1 : x > y ? 1 : 0; }
        if (d && P.sort.dir === 'desc' && (P.sort.by !== 'val' || val([a[0]], [], P.sort.i) != null && val([b[0]], [], P.sort.i) != null)) d = -d;
        return d || cmp(R[0])(a[0], b[0]); });
    };
    let rows = orderRows(naturalRows), excluded = [];
    if (R.length && P.top){const groups=[...new Set(rows.map(r=>r[0]))];if(groups.length>P.top){excluded=groups.slice(P.top);const keep=new Set(groups.slice(0,P.top));rows=rows.filter(r=>keep.has(r[0]));if(P.rest)rows.push([restKey,...R.slice(1).map(()=> '')]);}}
    const restVal = (cp, n) => { const os = data.filter(o => excluded.includes(String(dim(R[0])[2](o) ?? '')) && C.every((k, i) => i >= cp.length || String(dim(k)[2](o) ?? '') === cp[i])); if (!os.length) return null;
      const m = mea(V[n].m), calc = m && m[3] && typeof m[3] === 'object' && m[3].calc;
      return calc ? calc(k => { const z = V.findIndex(v => v.m === k), mk = mea(k); return z >= 0 ? agg(os.map(o => mea(V[z].m)[2](o)), 'sum') : mk ? agg(os.map(o => mk[2](o)), 'sum') : null; }) : agg(os.map(o => m[2](o)), V[n].agg); };
    const outVal = (rp, cp, n) => rp[0] === restKey ? restVal(cp, n) : val(rp, cp, n);
    return {data, rows, cols:sortT(colT, C), val:outVal, grand:V.map((v, n) => val([], [], n))};
  }
  function grid(P, X){
    const R = P.rows, C = P.cols, V = P.vals, cols = (C.length ? X.cols : [[]]).slice(0, 300), withTot = C.length > 0, body = [];
    const vrow = rp => [...cols.flatMap(ct => V.map((_, n) => ({v:X.val(rp, ct, n), n, heat:true}))), ...(withTot ? V.map((_, n) => ({v:X.val(rp, [], n), n, tot:true})) : [])];
    if (!R.length) body.push({lv:-1, labels:[L('Total', 'Total')], cells:vrow([])});
    else { let prev = [];
      X.rows.forEach(t => { let ch = false, isRest = t[0] === '\u0000REST';
        for (let l = 0; l < R.length - 1; l++) if (!isRest && (ch || prev[l] !== t[l])){ ch = true; const rp = t.slice(0, l + 1);
          body.push({lv:l, grp:true, labels:R.map((k, i) => i === l ? lab(k, t[i]) : ''), cells:P.sub ? vrow(rp).map(c => ({...c, heat:false})) : vrow(rp).map(c => ({...c, v:null}))}); }
        body.push({lv:R.length - 1, rest:isRest, labels:R.map((k, i) => isRest ? (i === 0 ? L('Resto', 'Rest') : '') : i === R.length - 1 ? lab(k, t[i]) : ''), full:R.map((k, i) => isRest ? (i === 0 ? L('Resto', 'Rest') : '') : lab(k, t[i])), cells:vrow(t)}); prev = t; }); }
    return {cols, withTot, body, foot:R.length ? vrow([]).map(c => ({...c, heat:false})) : null, truncated:C.length && X.cols.length > 300 ? X.cols.length : 0};
  }
  const pvFmt = (v, P, vd, X) => { if (v == null) return ''; if (P.show === 'pct' && X && X.grand[vd.n] ) v = v / X.grand[vd.n] * 100; if (P.show === 'pct') return A.fmtN(v, 1) + ' %';
    const vv = P.vals[vd.n]; if (vv.m === 'n' || vv.agg === 'cnt') return A.fmtN(v, 0); const m = mea(vv.m), f = m && m[3]; if (f === 'f4') return A.fmtN(v, 4); if (f === 'pct' || f && f.fmt === 'pct') return fmtv(v, 'pct'); return A.fmt(v); };
  const pctOK = P => P.vals.every(v => v.agg === 'sum' || v.agg === 'cnt');
  function headHTML(P, G){
    const R = P.rows, C = P.cols, V = P.vals, nH = Math.max(1, C.length + (V.length > 1 || !C.length ? 1 : 0)); let h = '';
    for (let i = 0; i < nH; i++){
      let tr = i === 0 ? (R.length ? R.map(k => `<th rowspan="${nH}">${esc(dim(k)[1])}</th>`).join('') : `<th rowspan="${nH}"></th>`) : '';
      if (i < C.length){ let a = 0; while (a < G.cols.length){ const pre = G.cols[a].slice(0, i + 1).join('\u0001'); let b = a; while (b < G.cols.length && G.cols[b].slice(0, i + 1).join('\u0001') === pre) b++;
          tr += `<th class="num cgh" colspan="${(b - a) * V.length}">${esc(lab(C[i], G.cols[a][i]))}</th>`; a = b; }
        if (i === 0 && G.withTot) tr += `<th class="num bl" colspan="${V.length}" rowspan="${C.length}">Total</th>`; }
      else tr += [...G.cols.map(() => 0), ...(G.withTot ? [0] : [])].map((_, ci) => V.map(v => `<th class="num${G.withTot && ci === G.cols.length ? ' bl' : ''}">${esc(V.length > 1 || !C.length ? valName(v) : '')}</th>`).join('')).join('');
      h += `<tr>${tr}</tr>`; }
    return h;
  }
  const chip = (src, label, used, extra = '') => `<span class="pvchip${used ? ' used' : ''}" draggable="true" data-drag="${src}" title="${esc(L('Arrástralo a Filas, Columnas, Valores o Filtros (o haz clic para añadirlo)', 'Drag it to Rows, Columns, Values or Filters (or click to add it)'))}">${extra}${esc(label)}</span>`;
  K.pivotView = () => {
    const P = cfg(), all = rowsOf(P.src), u = U(), srcs = A.sources();
    const aiOn=!!A.aiAsk||pvAimock(), ai=u.pvAi||{};delete ai.busy;const aiBar=aiOn?`<div class="pvAi"><div class="row"><b>${L('✨ Pedir a la IA','✨ Ask AI')}</b><input class="cell" data-ai-ask placeholder="${esc(L('gasto por cuenta y mes de 2025, las 10 mayores, en gráfico de barras, al panel','spend by account and month in 2025, top 10, as a bar chart, to dashboard'))}" value="${esc(ai.q||'')}"><button class="primary" data-kit="pvAi" ${pvAiBusy?'disabled':''}>${pvAiBusy?L('Pensando…','Thinking…'):L('Pedir','Ask')}</button></div>${ai.note||u.pvPrev?`<div class="tag">${esc(ai.note||'')}${u.pvPrev?` <button data-kit="pvAiUndo">${L('Deshacer','Undo')}</button>`:''}</div>`:''}</div>`:'';
    if (P.show === 'pct' && !pctOK(P)) P.show = 'val';
    const X = compute(P), G = grid(P, X), V = P.vals, used = new Set([...P.rows, ...P.cols, ...P.fz]);
    const views = S().views, cur = views.find(v => v.id === u.pvViewId), modified = cur && JSON.stringify(pvNorm(cur.cfg)) !== JSON.stringify(P), pinned = cur && (S().panel.items || []).some(i => i.k === 'view' && i.ref === cur.id);
    const zn = (z, title, hint) => { const a = zone(P, z);
      return `<div class="pvzone" data-zone="${z}"><div class="pvzh">${title}</div><div class="pvzb">${a.map((it, i) => {
        if (z === 'vals') return `<span class="pvchip val" draggable="true" data-drag="z:vals:${i}" data-i="${i}">${mea(it.m)[3] && typeof mea(it.m)[3] === 'object' && mea(it.m)[3].calc ? '' : `<select data-kitf="agg" data-i="${i}">${PV_AGG().map(([k, l]) => `<option value="${k}" ${it.agg === k ? 'selected' : ''}>${l}</option>`).join('')}</select> `}${esc(mea(it.m)[1])}<button class="x" data-kit="pvRm" data-zone="vals" data-i="${i}">×</button></span>`;
        const sel = P.fsel[it], nAll = z === 'fz' ? new Set(all.map(o => String(dim(it)[2](o)))).size : 0;
        return `<span class="pvchip${z === 'fz' && Array.isArray(sel) ? ' filtered' : ''}" draggable="true" data-drag="z:${z}:${i}" data-i="${i}">${z === 'fz' ? `<a href="#" data-kit="pvFopen" data-k="${it}">${esc(dim(it)[1])} <b>${Array.isArray(sel) ? `${sel.length}/${nAll}` : L('todos', 'all')}</b> ▾</a>` : esc(dim(it)[1])}<button class="x" data-kit="pvRm" data-zone="${z}" data-i="${i}">×</button></span>`; }).join('') || `<span class="tag">${hint}</span>`}</div></div>`; };
    let fp = '';
    if (u.pvOpen && P.fz.includes(u.pvOpen)){ const k = u.pvOpen, d = dim(k), sel = P.fsel[k], vals = [...new Set(all.filter(o => qok(P, o) && pass(P, o, k)).map(o => String(d[2](o))))].sort(cmp(k));
      fp = `<div class="pvfilter"><div class="ehead"><b>${L('Filtro', 'Filter')} · ${esc(d[1])}</b><span class="sp"></span><button data-kit="pvFall" data-k="${k}">${L('Todos', 'All')}</button><button data-kit="pvFnone" data-k="${k}">${L('Ninguno', 'None')}</button><button class="primary" data-kit="pvFclose">${L('Cerrar', 'Close')}</button></div>
        <div class="pvfvals">${vals.map(v => `<label class="row"><input type="checkbox" data-kitf="fv" data-v="${esc(v)}" data-k="${k}" ${!Array.isArray(sel) || sel.includes(v) ? 'checked' : ''}> ${esc(lab(k, v))}</label>`).join('')}</div></div>`; }
    const R = P.rows, lead = Math.max(1, R.length);
    const mx = V.map((_, n) => Math.max(0, ...G.body.filter(r=>!r.rest).flatMap(r => r.cells.filter(c => c.n === n && c.heat && c.v != null).map(c => Math.abs(c.v)))));
    const td = c => { const a = !c.rest && c.heat && P.heat && c.v != null && mx[c.n] ? Math.round(Math.abs(c.v) / mx[c.n] * 38) : 0;
      return `<td class="num${c.tot ? ' bl' : ''}"${a ? ` style="background:color-mix(in srgb, var(--accent) ${a}%, transparent)"` : ''}>${c.tot ? '<b>' : ''}${pvFmt(c.v, P, c, X)}${c.tot ? '</b>' : ''}</td>`; };
    const body = G.body.map(r => `<tr class="${r.grp ? 'grp' : ''}">${R.length ? r.labels.map(l => `<td>${esc(l)}</td>`).join('') : `<td><b>${esc(r.labels[0])}</b></td>`}${r.cells.map(c=>td({...c,rest:r.rest})).join('')}</tr>`).join('');
    const foot = G.foot ? `<tfoot><tr><td colspan="${lead}">Total</td>${G.foot.map(c => `<td class="num${c.tot ? ' bl' : ''}">${pvFmt(c.v, P, c, X)}</td>`).join('')}</tr></tfoot>` : '';
    const sum = [[L('Filtros', 'Filters'), P.fz.map(k => dim(k)[1] + (Array.isArray(P.fsel[k]) ? ` (${P.fsel[k].length})` : '')).join(', ')], [L('Filas', 'Rows'), P.rows.map(k => dim(k)[1]).join(' › ')], [L('Columnas', 'Columns'), P.cols.map(k => dim(k)[1]).join(' › ')], [L('Valores', 'Values'), V.map(valName).join(', ')], [L('Orden / Top', 'Sort / Top'), `${P.sort ? `${P.sort.by === 'label' ? L('Etiqueta', 'Label') : valName(V[P.sort.i])} ${P.sort.dir === 'asc' ? '↑' : '↓'}` : L('natural', 'natural')}${P.top ? ` · ${P.top}${P.rest ? ' + ' + L('Resto', 'Rest') : ''}` : ''}`]];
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
      ${u.pvColl ? '' : `<div class="pvwrap"><div class="pvfields" data-zone="list"><div class="pvzh">${L('Campos', 'Fields')} <span class="tag">${L('(arrástralos; suéltalos aquí para quitarlos)', '(drag them; drop here to remove)')}</span></div>
          <div class="pvlist">${dimsOf().map(d => chip('d:' + d[0], d[1], used.has(d[0]))).join('')}</div>
          <div class="pvzh" style="margin-top:8px">${L('Medidas', 'Measures')}</div>
          <div class="pvlist">${measOf().map(m => chip('m:' + m[0], m[1], V.some(v => v.m === m[0]), '∑ ')).join('')}</div></div>
        <div class="pvzones">${zn('fz', L('Filtros', 'Filters'), L('Arrastra aquí para filtrar', 'Drag here to filter'))}${zn('cols', L('Columnas', 'Columns'), L('Arrastra aquí campos para las columnas', 'Drag fields here for the columns'))}${zn('rows', L('Filas', 'Rows'), L('Arrastra aquí campos para las filas', 'Drag fields here for the rows'))}${zn('vals', L('Valores', 'Values'), L('Arrastra aquí medidas', 'Drag measures here'))}</div></div>${fp}`}</div>
      <div class="pvctl"><input class="cell" style="width:220px" placeholder="${esc(L('Buscar', 'Search'))}" data-kitq="1" value="${esc(P.q)}">
        ${R.length ? `<label>${L('Ordenar', 'Sort')} <select class="cell" style="width:auto" data-kitf="sort"><option value="" ${!P.sort ? 'selected' : ''}>${L('— natural —', '— natural —')}</option><option value="label" ${P.sort && P.sort.by === 'label' ? 'selected' : ''}>${L('Etiqueta', 'Label')}</option>${V.map((v, i) => `<option value="val:${i}" ${P.sort && P.sort.by === 'val' && P.sort.i === i ? 'selected' : ''}>${esc(valName(v))}</option>`).join('')}</select></label>
        <select class="cell" style="width:auto" data-kitf="sortdir" aria-label="${esc(L('Dirección', 'Direction'))}" ${P.sort ? '' : 'disabled'}><option value="asc" ${!P.sort || P.sort.dir === 'asc' ? 'selected' : ''}>↑ ${L('asc', 'asc')}</option><option value="desc" ${P.sort && P.sort.dir === 'desc' ? 'selected' : ''}>↓ ${L('desc', 'desc')}</option></select>
        <label>${L('Top', 'Top')} <input class="cell" type="number" min="0" max="1000" step="1" style="width:72px" data-kitf="top" value="${P.top}"></label>${P.top ? `<label class="row"><input type="checkbox" data-kitf="rest" ${P.rest ? 'checked' : ''}> ${L('Resto', 'Rest')}</label>` : ''}` : ''}
        <label>${L('Mostrar', 'Show')} <select class="cell" style="width:auto" data-kitf="show"><option value="val" ${P.show === 'val' ? 'selected' : ''}>${L('Valores', 'Values')}</option>${pctOK(P) ? `<option value="pct" ${P.show === 'pct' ? 'selected' : ''}>${L('% del total', '% of total')}</option>` : ''}</select></label>
        <label class="row"><input type="checkbox" data-kitf="sub" ${P.sub ? 'checked' : ''}> ${L('subtotales', 'subtotals')}</label><label class="row"><input type="checkbox" data-kitf="heat" ${P.heat ? 'checked' : ''}> ${L('mapa de calor', 'heat map')}</label>
        <span class="sp" style="flex:1"></span><button data-kit="pvSwap">${L('⇄ Filas / columnas', '⇄ Rows / columns')}</button><button data-kit="pvXls">${L('Exportar vista a Excel', 'Export view to Excel')}</button></div></div>
      ${G.truncated ? `<div class="alert">${L(`Hay ${G.truncated} columnas; se muestran las 300 primeras.`, `There are ${G.truncated} columns; the first 300 are shown.`)}</div>` : ''}
      ${V.length ? `<div class="tw tall"><table class="pvt"><thead>${headHTML(P, G)}</thead><tbody>${body || `<tr><td colspan="99" class="empty">${L('Sin datos con estos filtros.', 'No data with these filters.')}</td></tr>`}</tbody>${foot}</table></div>` : `<div class="card empty">${L('Arrastra al menos una medida a Valores.', 'Drag at least one measure to Values.')}</div>`}</div>`;
  };
  function pvMove(src, zn, idx){
    const P = cfg();
    if (src.startsWith('m:')){ if (zn !== 'vals') return; const m = mea(src.slice(2)); P.vals.splice(idx ?? P.vals.length, 0, {m:src.slice(2), agg:m && m[3] === 'f4' ? 'avg' : 'sum'}); return done(); }
    let item;
    if (src.startsWith('d:')) item = src.slice(2);
    else { const [, z, i] = src.split(':'), a = zone(P, z); item = a[+i];
      if (z === 'vals'){ const sorted=P.sort&&P.sort.by==='val'?P.vals[P.sort.i]?.m:null;a.splice(+i, 1); if (zn === 'vals'){ if (idx != null && idx > +i) idx--; P.vals.splice(idx ?? P.vals.length, 0, item); }if(sorted){const si=P.vals.findIndex(v=>v.m===sorted);if(si<0)P.sort=null;else P.sort.i=si;} return done(); }
      if (zn === z && idx != null && idx > +i) idx--; }
    if (zn === 'vals') return;
    ['rows', 'cols', 'fz'].forEach(z => { const a = zone(P, z), k = a.indexOf(item); if (k >= 0) a.splice(k, 1); });
    if (zn !== 'list'){ const a = zone(P, zn); a.splice(Math.min(idx ?? a.length, a.length), 0, item); }
    if (!P.fz.includes(item)){ delete P.fsel[item]; if (U().pvOpen === item) U().pvOpen = null; }
    done();
  }
  function done(){ A.saveUi(); A.render(); }
  // datos de una configuración en forma de tabla (para el panel, la imagen y la presentación)
  function viewTable(P){
    const X = compute(P), G = grid(P, X), V = P.vals, R = P.rows, C = P.cols;
    const head = [...(R.length ? R.map(k => dim(k)[1]) : ['']), ...G.cols.flatMap(ct => V.map(v => [...ct.map((x, i) => lab(C[i], x)), V.length > 1 || !C.length ? valName(v) : ''].filter(Boolean).join(' · '))), ...(G.withTot ? V.map(v => 'Total' + (V.length > 1 ? ' · ' + valName(v) : '')) : [])];
    const rows = G.body.map(r => ({c:[...(R.length ? r.labels : [r.labels[0]]), ...r.cells.map(c => pvFmt(c.v, P, c, X))], cls:r.grp ? 'grp' : ''}));
    if (G.foot) rows.push({c:['Total', ...R.slice(1).map(() => ''), ...G.foot.map(c => pvFmt(c.v, P, c, X))], cls:'tot'});
    return {head, rows, lead:Math.max(1, R.length)};
  }
  function viewSeries(P){
    if (!P.vals.length || !P.rows.length) return null;
    const P1 = Object.assign({}, P, {rows:[P.rows[0]], cols:P.cols.slice(0, 1)}), X = compute(P1), allCats=X.rows.map(r=>r[0]), hasRest=allCats.includes('\u0000REST'), cats=allCats.filter(k=>k!=='\u0000REST').slice(0,Math.max(0,40-(hasRest?1:0)));if(hasRest)cats.push('\u0000REST');
    const series = P1.cols.length ? X.cols.slice(0, 8).map(c => ({n:lab(P1.cols[0], c[0]), fmt:(mea(P1.vals[0].m)||[])[3]?.fmt, v:cats.map(k => X.val([k], c, 0))})) : P1.vals.slice(0, 8).map((v, n) => ({n:valName(v), fmt:(mea(v.m)||[])[3]?.fmt, v:cats.map(k => X.val([k], [], n))}));
    return {cats:cats.map(k => k === '\u0000REST' ? L('Resto', 'Rest') : lab(P1.rows[0], k)), series};
  }
  K.viewTable = viewTable; K.viewSeries = viewSeries;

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
  const tblHTML = d => `<div class="tw kc-tw"><table class="dtbl kc-t"><thead><tr>${d.head.map((h, i) => `<th class="${i >= (d.lead || 1) ? 'num' : ''}">${esc(h)}</th>`).join('')}</tr></thead><tbody>${d.rows.slice(0, 80).map(r => `<tr class="${r.cls || ''}">${r.c.map((c, i) => `<td class="${i >= (d.lead || 1) || (d.align && d.align[i] === 'r') ? 'num' : ''}">${typeof c === 'number' ? A.fmt(c) : esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>${d.rows.length > 80 ? `<p class="tag">${L(`Se muestran 80 de ${d.rows.length} filas.`, `Showing 80 of ${d.rows.length} rows.`)}</p>` : ''}`;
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
    let m = document.getElementById('kitModal'); if (!m){ m = document.createElement('div'); m.id = 'kitModal'; m.className = 'kit-back'; document.body.appendChild(m); m.addEventListener('click', onClick, true); m.addEventListener('mousedown', ev => { if (ev.target === m) m.remove(); }); }
    m.innerHTML = `<div class="kit-modal kit-scope">${html}</div>`;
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
      let x2 = 16; r.c.forEach((c, i) => { const s = typeof c === 'number' ? A.fmt(c) : String(c ?? ''); out.push(T(i < lead ? x2 + pad : x2 + cw[i] - pad, yy + 16, s.length > 48 ? s.slice(0, 47) + '…' : s, {fs, b:tot || grp, a:i < lead ? 'start' : 'end', fill:/^-|^−/.test(s) && i >= lead ? '#B42318' : INK})); x2 += cw[i]; }); });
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
    const tr = (cells, ri, cls) => `<a:tr h="${EM(rh)}">${cells.map((c, ci) => { const head = ri === 0, fill = head ? PCN.navy : cls === 'tot' ? PCN.band : cls === 'grp' ? 'F2F6FB' : null, s = typeof c === 'number' ? A.fmt(c) : String(c ?? '');
      return `<a:tc><a:txBody><a:bodyPr/><a:lstStyle/>${para(s.length > 60 ? s.slice(0, 59) + '…' : s, {size:fs, bold:head || cls === 'tot' || cls === 'grp', color:head ? PCN.white : PCN.ink, align:ci < lead ? 'l' : 'r'})}</a:txBody><a:tcPr marL="${EM(0.06)}" marR="${EM(0.06)}" marT="${EM(0.02)}" marB="${EM(0.02)}" anchor="ctr">${ln('lnL')}${ln('lnR')}${ln('lnT')}${ln('lnB', head ? null : 'E5E7EB')}${fill ? solid(fill) : '<a:noFill/>'}</a:tcPr></a:tc>`; }).join('')}</a:tr>`;
    return `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="${nid()}" name="Tabla ${pId}"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr><p:xfrm><a:off x="${EM(x)}" y="${EM(y)}"/><a:ext cx="${EM(w)}" cy="${EM(rh * (rows.length + 1))}"/></p:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblPr firstRow="1"/><a:tblGrid>${widths.map(v => `<a:gridCol w="${EM(v)}"/>`).join('')}</a:tblGrid>${tr(d.head, 0)}${rows.map((r, i) => tr(r.c, i + 1, r.cls)).join('')}</a:tbl></a:graphicData></a:graphic></p:graphicFrame>`;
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
    const data = rows.map((r, ri) => `<row r="${ri + 1}">${r.map((v, ci) => v === '' || v == null ? '' : typeof v === 'number' || v && typeof v === 'object' && typeof v.v === 'number' ? `<c r="${col(ci)}${ri + 1}" s="${v && v.pct ? '3' : '1'}"><v>${typeof v === 'number' ? v : v.v}</v></c>` : `<c r="${col(ci)}${ri + 1}" t="inlineStr"${ri < 2 ? ' s="2"' : ''}><is><t xml:space="preserve">${x(v)}</t></is></c>`).join('')}</row>`).join('');
    return new Blob([zip([['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>'],
      ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
      ['xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${x(name).slice(0, 31)}" sheetId="1" r:id="rId1"/></sheets></workbook>`],
      ['xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'],
      ['xl/styles.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="10" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs></styleSheet>'],
      ['xl/worksheets/sheet1.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${data}</sheetData></worksheet>`]])], {type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
  }
  function pvXls(){
    const P = cfg(), X = compute(P), G = grid(P, X), V = P.vals, R = P.rows, C = P.cols;
    const num = c => { if(c.v==null)return'';const m=mea(V[c.n].m),f=m&&m[3]; if(f==='pct')return fmtv(c.v,'pct'); if(f&&f.fmt==='pct')return {v:c.v,pct:true}; return P.show==='pct'&&X.grand[c.n]?r2(c.v/X.grand[c.n]*100):c.v; };
    const hdr = [...(R.length ? R.map(k => dim(k)[1]) : ['']), ...G.cols.flatMap(ct => V.map(v => [...ct.map((x, i) => lab(C[i], x)), V.length > 1 || !C.length ? valName(v) : ''].filter(Boolean).join(' · '))), ...(G.withTot ? V.map(v => 'Total' + (V.length > 1 ? ' · ' + valName(v) : '')) : [])];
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
      return `<table class="kp-t" style="font-size:${fs}px"><thead><tr>${d.head.map((h, i) => `<th class="${i >= lead ? 'num' : ''}">${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr class="${r.cls || ''}">${r.c.map((c, i) => { const s = typeof c === 'number' ? A.fmt(c) : String(c ?? '');
        return `<td class="${i >= lead || (d.align && d.align[i] === 'r') ? 'num' : ''}${i >= lead && /^-|^−/.test(s) ? ' neg' : ''}" title="${esc(s)}">${esc(s)}</td>`; }).join('')}</tr>`).join('')}</tbody></table>`; };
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
      case 'pvAiUndo': if(u.pvPrev){u.pv=pvNorm(JSON.parse(JSON.stringify(u.pvPrev.cfg)));u.pvViewId=u.pvPrev.viewId;delete u.pvPrev;u.pvAi.note='';A.saveUi();return A.render();} return;
      case 'pvRm': { const P = cfg(), z = zone(P, d.zone), i=+d.i, it = z.splice(i, 1)[0]; if(d.zone==='vals'&&P.sort&&P.sort.by==='val'){if(P.sort.i===i)P.sort=null;else if(P.sort.i>i)P.sort.i--;}if (d.zone === 'fz'){ delete P.fsel[it]; if (u.pvOpen === it) u.pvOpen = null; } return done(); }
      case 'pvToggle': u.pvColl = !u.pvColl; return done();
      case 'pvFopen': u.pvOpen = u.pvOpen === d.k ? null : d.k; return done();
      case 'pvFclose': u.pvOpen = null; return done();
      case 'pvFall': delete cfg().fsel[d.k]; return done();
      case 'pvFnone': cfg().fsel[d.k] = []; return done();
      case 'pvSwap': { const P = cfg(), r = P.rows; P.rows = P.cols; P.cols = r; if(P.sort&&P.sort.by==='val'){const v=P.vals[P.sort.i];P.sort.i=P.vals.findIndex(x=>x.m===v.m);} return done(); }
      case 'pvReset': u.pv = pvNorm(null); u.pvViewId = null; u.pvOpen = null; return done();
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
    const t = ev.target, d = t.dataset; if (A.aiBarEvent && t.closest && t.closest('[data-ai-bar]')){ A.aiBarEvent(t); return; } if (!d || !d.kitf) return; ev.stopImmediatePropagation();
    const u = U(), v = t.value;
    if (d.kitf === 'show' && d.kid){ const it = itemById(d.kid); if (it){ it.show = v; A.commit(); } return; }
    if (d.kitf === 'src'){ const P = cfg(); P.src = v; P.fsel = {}; return done(); }
    if (d.kitf === 'show' || d.kitf === 'sub' || d.kitf === 'heat'){ cfg()[d.kitf] = t.type === 'checkbox' ? t.checked : v; return done(); }
    if (d.kitf === 'sort'){ const P = cfg(); P.sort = v === 'label' ? {by:'label', i:0, dir:'asc'} : v.startsWith('val:') ? {by:'val', i:+v.slice(4), dir:'asc'} : null; return done(); }
    if (d.kitf === 'sortdir'){ const P = cfg(); if (P.sort) P.sort.dir = v; return done(); }
    if (d.kitf === 'top'){ cfg().top = Math.min(1000, Math.max(0, Math.floor(Number(v) || 0))); return done(); }
    if (d.kitf === 'rest'){ cfg().rest = t.checked; return done(); }
    if (d.kitf === 'agg'){ const x = cfg().vals[+d.i]; if (x) x.agg = v; return done(); }
    if (d.kitf === 'pvSend'){ t.value = ''; if (v && A.sendTo) sendView(v); return; }
    if (d.kitf === 'view'){ const x = S().views.find(x => x.id === v); u.pvViewId = x ? x.id : null; if (x) u.pv = pvNorm(JSON.parse(JSON.stringify(x.cfg))); u.pvOpen = null; return done(); }
    if (d.kitf === 'fv'){ const P = cfg(), k = d.k, d2 = dim(k), vals = [...new Set(rowsOf(P.src).filter(o => qok(P, o) && pass(P, o, k)).map(o => String(d2[2](o))))];
      let sel = Array.isArray(P.fsel[k]) ? [...P.fsel[k]] : vals.slice(); if (t.checked){ if (!sel.includes(d.v)) sel.push(d.v); } else sel = sel.filter(x => x !== d.v);
      if (vals.every(x => sel.includes(x))) delete P.fsel[k]; else P.fsel[k] = sel; return done(); }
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
    R.addEventListener('input', ev => { const t=ev.target;if(t.matches&&t.matches('[data-ai-ask]')){const u=U();u.pvAi=u.pvAi||{};u.pvAi.q=t.value;} }, true);
    R.addEventListener('keydown', ev => { if(ev.target.matches&&ev.target.matches('[data-ai-ask]')&&ev.key==='Enter'){ev.preventDefault();ev.stopImmediatePropagation();pvAiRun();} }, true);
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
.pvfilter{border:1px solid var(--warn);border-radius:4px;padding:10px;margin-top:10px;background:var(--panel)}.pvfvals{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:4px 14px;max-height:220px;overflow:auto}`;
  // estilos del kit una sola vez
  if (!document.getElementById('kit-css')){ const st = document.createElement('style'); st.id = 'kit-css'; st.textContent = K.css; document.head.appendChild(st); }
  return K;
}
/* @@kit-end */
