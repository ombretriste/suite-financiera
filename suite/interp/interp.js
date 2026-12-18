/* @@interp-start */
(() => {
  'use strict';

  const W = typeof window !== 'undefined' ? window : globalThis;
  function fmtDate(v){if(!v)return '';const d=new Date(v);return isNaN(d)?String(v):d.toLocaleString(undefined,{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'});}
  let translator = null;
  const CONCEPTS = [
    ['sociedad','sociedad','company'], ['nombre_sociedad','nombre de sociedad','company name'],
    ['cuenta','cuenta','account'], ['nombre_cuenta','nombre de cuenta','account name'],
    ['debe','debe','debit'], ['haber','haber','credit'], ['importe','importe','amount'],
    ['moneda','moneda','currency'], ['fecha','fecha','date'], ['fecha_valor','fecha valor','value date'],
    ['periodo','periodo','period'], ['ejercicio','ejercicio','fiscal year'], ['concepto','concepto','description'],
    ['asiento','asiento','entry'], ['referencia','referencia','reference'], ['documento','documento','document'],
    ['unidad_negocio','unidad de negocio','business unit'], ['centro_coste','centro de coste','cost center'],
    ['programa','programa','program'], ['proyecto','proyecto','project'], ['contrapartida','contrapartida','counterparty'],
    ['proveedor','proveedor','supplier'], ['cliente','cliente','client'], ['factura','factura','invoice'],
    ['base','base','base'], ['iva','iva','vat'], ['total','total','total'], ['total_debe','total debe','total debit'],
    ['total_haber','total haber','total credit'], ['firmante','firmante','signatory'], ['email','email','email'],
    ['observaciones','observaciones','notes'], ['lineas_asiento','líneas de asiento','journal lines']
  ].map(([k,es,en]) => ({ k, es, en, kind: k === 'lineas_asiento' ? 'table' : 'both' }));

  function t(es, en) {
    try {
      if (translator) return translator(es, en);
      const fn = W.LG || W.L;
      if (typeof fn === 'function') return fn(es, en);
    } catch (_) {}
    return es;
  }
  function setT(fn) { translator = typeof fn === 'function' ? fn : null; }
  const enc = s => String(s ?? '').replace(/[<>&"']/g, c => ({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'}[c]));
  const XML_ENT = {lt:'<',gt:'>',quot:'"',apos:"'",amp:'&'};
  const dec = s => String(s || '').replace(/&(lt|gt|quot|apos|amp|#x[\da-f]+|#\d+);/gi,(all,n)=>{if(n[0]!=='#')return XML_ENT[n.toLowerCase()]??all;const c=n[1]==='x'||n[1]==='X'?parseInt(n.slice(2),16):+n.slice(1);return c>0&&c<0x110000?String.fromCodePoint(c):'';});
  const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', CSV_TYPE = 'text/csv;charset=utf-8', FILLABLE = ['xlsx','csv'];
  const u8 = s => new TextEncoder().encode(s);
  // Cadena latin1: cada byte es un carácter (para PDF).
  const latin1 = b => { let s=''; for(let i=0;i<b.length;i+=8192)s+=String.fromCharCode.apply(null,b.subarray(i,i+8192)); return s; };
  const bytes = x => x instanceof Uint8Array ? x : new Uint8Array(x);
  const utf8 = new TextDecoder();
  function fromB64(s) {
    if (typeof atob === 'function') return Uint8Array.from(atob(s), c => c.charCodeAt(0));
    return new Uint8Array(Buffer.from(s, 'base64'));
  }
  function toB64(b) {
    if (typeof btoa === 'function') { let s=''; for (const x of b) s += String.fromCharCode(x); return btoa(s); }
    return Buffer.from(b).toString('base64');
  }
  async function inflate(data, format) {
    const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream(format || 'deflate-raw'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  async function deflate(data) {
    const stream = new Blob([data]).stream().pipeThrough(new CompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  // Lee el ZIP por el directorio central (tamaños y posiciones reales, admite data descriptor, bit 3);
  // sin directorio central recorre las cabeceras locales y busca el descriptor si el tamaño local es 0.
  async function unzip(input) {
    const b = bytes(input), view = new DataView(b.buffer, b.byteOffset, b.byteLength), out = {};
    const put = async (name, method, packed) => {
      if (name.endsWith('/')) return;
      if (method===0) out[name]=packed; else if (method===8) out[name]=await inflate(packed); else throw new Error('Método ZIP no compatible: '+method);
    };
    let eocd=-1; for(let p=b.length-22;p>=Math.max(0,b.length-65557);p--)if(view.getUint32(p,true)===0x06054b50){eocd=p;break;}
    if(eocd>=0){
      const count=view.getUint16(eocd+10,true); let p=view.getUint32(eocd+16,true);
      if(p+46<=b.length&&view.getUint32(p,true)===0x02014b50){
        for(let i=0;i<count&&p+46<=b.length&&view.getUint32(p,true)===0x02014b50;i++){
          const method=view.getUint16(p+10,true), size=view.getUint32(p+20,true), nl=view.getUint16(p+28,true), el=view.getUint16(p+30,true), cl=view.getUint16(p+32,true), off=view.getUint32(p+42,true);
          const name=utf8.decode(b.subarray(p+46,p+46+nl));
          if(off+30>b.length||view.getUint32(off,true)!==0x04034b50)throw new Error('ZIP dañado: '+name);
          const start=off+30+view.getUint16(off+26,true)+view.getUint16(off+28,true);
          if(start+size>b.length)throw new Error('ZIP truncado: '+name);
          await put(name,method,b.slice(start,start+size)); p+=46+nl+el+cl;
        }
        return out;
      }
    }
    for (let p = 0; p + 30 <= b.length;) {
      if (view.getUint32(p, true) !== 0x04034b50) { p++; continue; }
      const flags=view.getUint16(p+6,true), method=view.getUint16(p+8,true); let size=view.getUint32(p+18,true);
      const nl=view.getUint16(p+26,true), el=view.getUint16(p+28,true), start=p+30+nl+el;
      const name=utf8.decode(b.subarray(p+30,p+30+nl));
      if((flags&8)&&!size){let q=start;for(;q+16<=b.length;q++)if(view.getUint32(q,true)===0x08074b50&&view.getUint32(q+8,true)===q-start)break;if(q+16>b.length)throw new Error('ZIP truncado: '+name);size=q-start;}
      if (start + size > b.length) throw new Error('ZIP truncado: ' + name);
      await put(name,method,b.slice(start,start+size));
      p=start+size;
      if (p+4<=b.length && view.getUint32(p,true)===0x08074b50) p+=16;
    }
    return out;
  }
  const crcTable = (() => { const a=[]; for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;a[n]=c>>>0;}return a; })();
  function crc32(b) { let c=-1; for(const x of b)c=crcTable[(c^x)&255]^(c>>>8); return (c^-1)>>>0; }
  // Crea ZIP con CRC propio; las entradas pequeñas pueden quedar en STORE.
  async function zip(files, type) {
    const locals=[], centrals=[]; let offset=0;
    for(const [name,value] of Object.entries(files)) {
      const n=new TextEncoder().encode(name), raw=typeof value==='string'?new TextEncoder().encode(value):bytes(value);
      const compressed=await deflate(raw), store=compressed.length>=raw.length, packed=store?raw:compressed, method=store?0:8, crc=crc32(raw);
      const h=new Uint8Array(30+n.length),v=new DataView(h.buffer); v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(6,0x800,true);v.setUint16(8,method,true);v.setUint32(14,crc,true);v.setUint32(18,packed.length,true);v.setUint32(22,raw.length,true);v.setUint16(26,n.length,true);h.set(n,30);locals.push(h,packed);
      const c=new Uint8Array(46+n.length),d=new DataView(c.buffer);d.setUint32(0,0x02014b50,true);d.setUint16(4,20,true);d.setUint16(6,20,true);d.setUint16(8,0x800,true);d.setUint16(10,method,true);d.setUint32(16,crc,true);d.setUint32(20,packed.length,true);d.setUint32(24,raw.length,true);d.setUint16(28,n.length,true);d.setUint32(42,offset,true);c.set(n,46);centrals.push(c);offset+=h.length+packed.length;
    }
    const centralSize=centrals.reduce((n,x)=>n+x.length,0), end=new Uint8Array(22),v=new DataView(end.buffer);v.setUint32(0,0x06054b50,true);v.setUint16(8,centrals.length,true);v.setUint16(10,centrals.length,true);v.setUint32(12,centralSize,true);v.setUint32(16,offset,true);
    return new Blob([...locals,...centrals,end],{type:type||'application/zip'});
  }
  const colNum = s => { let n=0; for(const c of s)n=n*26+c.charCodeAt(0)-64; return n; };
  const colName = n => { let s=''; for(;n;n=Math.floor((n-1)/26))s=String.fromCharCode(65+(n-1)%26)+s; return s; };
  const cellRef=(c,r)=>colName(c)+r;
  function csvParse(text) {
    const sample=text.split(/\r?\n/,1)[0]||'';
    const delim=[';',',','\t'].map(ch=>[ch,(sample.match(new RegExp(ch==='\t'?'\\t':ch===';'?'\\;':',','g'))||[]).length]).sort((a,b)=>b[1]-a[1])[0][0];
    const rows=[]; let row=[], value='', quoted=false;
    for(let i=0;i<text.length;i++){const ch=text[i];if(ch==='"'&&quoted&&text[i+1]==='"'){value+='"';i++;}else if(ch==='"')quoted=!quoted;else if(ch===delim&&!quoted){row.push(value);value='';}else if((ch==='\n'||ch==='\r')&&!quoted){if(ch==='\r'&&text[i+1]==='\n')i++;row.push(value);rows.push(row);row=[];value='';}else value+=ch;}
    if(value!==''||row.length){row.push(value);rows.push(row);} return {rows,delim};
  }
  function xmlAttr(s,name) { const m=s.match(new RegExp('(?:^|\\s)'+name+'\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\')')); return m?dec(m[1]??m[2]):''; }
  function xmlText(s) { return dec(s.replace(/<[^>]*>/g,'')); }
  function parseDateSerial(n) { return new Date(Date.UTC(1899,11,30)+Number(n)*86400000).toISOString().slice(0,10); }
  function dateFormat(fmt,id) {
    if([14,15,16,17,18,19,20,21,22,45,46,47].includes(id))return true;
    fmt=String(fmt||'').replace(/"[^"]*"|\\.|\[[^\]]*\]/g,'').toLowerCase();
    return /[dmy]/.test(fmt) && (/[dy]/.test(fmt) || /m/.test(fmt));
  }
  function parseRelationships(xml) { const m={}; for(const x of xml.matchAll(/<Relationship\b([^>]*)\/?\s*>/g))m[xmlAttr(x[1],'Id')]=xmlAttr(x[1],'Target'); return m; }
  function normalizePart(base,target) { if(target.startsWith('/'))return target.slice(1); const parts=base.split('/'); for(const p of target.split('/')){if(!p||p==='.')continue;if(p==='..')parts.pop();else parts.push(p);}return parts.join('/'); }
  function workbookSheets(files) {
    const wb=utf8.decode(files['xl/workbook.xml']||new Uint8Array()), rel=parseRelationships(utf8.decode(files['xl/_rels/workbook.xml.rels']||new Uint8Array()));
    const result=[]; for(const m of wb.matchAll(/<(?:\w+:)?sheet\b([^>]*)\/?\s*>/g)){const a=m[1],name=xmlAttr(a,'name'),rid=xmlAttr(a,'r:id');if(name&&rel[rid])result.push({name,path:normalizePart('xl',rel[rid]),state:xmlAttr(a,'state')||''});} return result;
  }
  // Texto de <si>/<is>: <t> normales o autocerrados; se ignoran las lecturas fonéticas (<rPh>, <phoneticPr>).
  function runsText(s) { return [...String(s||'').replace(/<(?:\w+:)?rPh\b[\s\S]*?<\/(?:\w+:)?rPh>|<(?:\w+:)?phoneticPr\b[^>]*>/g,'').matchAll(/<(?:\w+:)?t\b[^>]*?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?t>)/g)].map(m=>dec(m[1]||'')).join(''); }
  function parseAttrs(source) {
    const attrs = {};
    for (const m of String(source||'').matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) attrs[m[1]] = dec(m[2]??m[3]);
    return attrs;
  }
  // Filas y celdas de sheetData; fila autocerrada <row r="3"/> no se traga la siguiente; sin r= se infiere por posición.
  const ROW_RE=/<(?:\w+:)?row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?row>)/g, CELL_RE=/<(?:\w+:)?c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g;
  function parseRowsXml(body) {
    const rows=[]; let prev=0;
    for(const rm of String(body||'').matchAll(ROW_RE)){
      const attrs=parseAttrs(rm[1]), r=+attrs.r||prev+1; prev=r; delete attrs.r; const cells=[]; let pc=0;
      for(const cm of (rm[2]||'').matchAll(CELL_RE)){const a=parseAttrs(cm[1]),ref=String(a.r||'').match(/^\$?([A-Z]{1,3})\$?\d+$/),c=ref?colNum(ref[1]):pc+1;pc=c;delete a.r;cells.push({c,attrs:a,inner:cm[2]||''});}
      rows.push({r,attrs,cells});
    }
    return rows;
  }
  const sheetDataBody = xml => (String(xml).match(/<(?:\w+:)?sheetData\b[^>]*>([\s\S]*?)<\/(?:\w+:)?sheetData>/)||[])[1]||'';
  // Hoja de cálculo: valores (+ serial n de fechas), estilo s, fórmulas (las compartidas se traducen a la celda hija),
  // merges, anchos de columna, alturas de fila, filas/columnas ocultas y vista (líneas de cuadrícula).
  function parseXlsxSheet(xml, shared, styleInfo, name, path) {
    const rows=[];let maxR=0,maxC=0;const masters={},children=[],rowInfo={};
    for(const rw of parseRowsXml(sheetDataBody(xml))){
      const rn=rw.r;if(!rn||rn>2000)continue;const row=[];
      if(rw.attrs.ht||rw.attrs.hidden==='1'||rw.attrs.hidden==='true')rowInfo[rn]={ht:+rw.attrs.ht||0,hidden:rw.attrs.hidden==='1'||rw.attrs.hidden==='true'};
      for(const cell of rw.cells){
        const a=cell.attrs,body=cell.inner,ci=cell.c;if(ci>60)continue;
        const typ=a.t||'n',vtag=(body.match(/<(?:\w+:)?v\b[^>]*>([\s\S]*?)<\/(?:\w+:)?v>/)||[])[1]||'',fm=body.match(/<(?:\w+:)?f\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?f>)/);
        let f=fm&&fm[2]?dec(fm[2]):'',value=vtag?dec(vtag):'',type=typ,serial=null;const style=+(a.s||0);
        if(typ==='s'){value=shared[+vtag]??'';type='s';}else if(typ==='inlineStr'){value=runsText(body);type='s';}else if(typ==='b'){value=vtag==='1';type='b';}else if(typ==='n'||!typ){value=vtag===''?'':Number(vtag);type='n';const fmt=styleInfo.xfs[style]||0;if(vtag!==''&&dateFormat(styleInfo.formats[fmt],fmt)){serial=Number(vtag);value=parseDateSerial(vtag);type='d';}}else if(typ==='str')value=dec(vtag);
        if(fm){const fa=parseAttrs(fm[1]);if(fa.t==='shared'&&fa.si!=null){if(f&&fa.ref)masters[fa.si]={text:f,r:rn,c:ci};else if(!f)children.push({row,ci,rn,si:fa.si});}}
        const out={v:value,t:type,f};if(style)out.s=style;if(serial!=null)out.n=serial;row[ci-1]=out;maxC=Math.max(maxC,ci);
      }
      rows[rn-1]=row;maxR=Math.max(maxR,rn);
    }
    for(const ch of children){const m=masters[ch.si],cell=ch.row[ch.ci-1];if(m&&cell)cell.f=translateFormula(m.text,ch.rn-m.r,ch.ci-m.c);}
    const merges=[...xml.matchAll(/<(?:\w+:)?mergeCell\b[^>]*\bref="([^"]+)"/g)].map(m=>m[1]);
    const cols=[...((xml.match(/<(?:\w+:)?cols\b[^>]*>([\s\S]*?)<\/(?:\w+:)?cols>/)||[])[1]||'').matchAll(/<(?:\w+:)?col\b([^>]*?)\/?>/g)].map(m=>{const a=parseAttrs(m[1]);return {min:+a.min||1,max:+a.max||+a.min||1,width:+a.width||0,hidden:a.hidden==='1'||a.hidden==='true',s:+a.style||0};});
    const fp=parseAttrs((xml.match(/<(?:\w+:)?sheetFormatPr\b([^>]*?)\/?>/)||[])[1]||''),sv=parseAttrs((xml.match(/<(?:\w+:)?sheetView\b([^>]*?)\/?>/)||[])[1]||'');
    return {name,rows,maxR,maxC,merges,path,cols,rowInfo,defColW:+fp.defaultColWidth||0,baseColW:fp.baseColWidth!=null?+fp.baseColWidth:8,defRowH:+fp.defaultRowHeight||15,grid:sv.showGridLines!=='0'&&sv.showGridLines!=='false'};
  }
  // PDF: el archivo se trata como latin1 (byte a byte); los streams FlateDecode se inflan sobre sus bytes reales
  // y el texto se saca de los bloques BT…ET (Tj, TJ, ', ") de los streams de contenido.
  async function parsePdf(buf) {
    const raw=bytes(buf), source=latin1(raw), chunks=[];
    const re=/stream(\r\n|\n|\r)/g; let m;
    while((m=re.exec(source))){
      if(source.slice(m.index-3,m.index)==='end')continue;
      const start=m.index+m[0].length, objAt=source.lastIndexOf('obj',m.index), dict=source.slice(objAt>=0?objAt:Math.max(0,m.index-2000),m.index);
      const lm=dict.match(/\/Length\s+(\d+)(?!\s+\d+\s+R)/); let end=lm?start+(+lm[1]):-1;
      if(end<0||end>source.length||!/^\s*endstream/.test(source.slice(end,end+40))){end=source.indexOf('endstream',start);if(end<0)break;while(end>start&&/[\r\n]/.test(source[end-1]))end--;}
      re.lastIndex=end;
      if(/\/Subtype\s*\/(?:Image|Type1C|CIDFontType0C|OpenType)|\/Length[123]\b|\/Type\s*\/(?:XRef|ObjStm|Metadata)/.test(dict))continue;
      const data=raw.subarray(start,end);
      if(!/\/Filter/.test(dict)){chunks.push(source.slice(start,end));continue;}
      if(!/\/FlateDecode/.test(dict)||/\/(?:DCT|JPX|CCITTFax|JBIG2|LZW|ASCII85|ASCIIHex|RunLength)Decode/.test(dict))continue;
      let out=null; for(const fmt of ['deflate','deflate-raw']){try{out=await inflate(data,fmt);break;}catch(_){}}
      if(out)chunks.push(latin1(out));
    }
    if(!chunks.length)chunks.push(source);
    const literal=(s,start)=>{let depth=1,result='',i=start+1;for(;i<s.length&&depth;i++){const c=s[i];if(c==='\\'){const n=s[++i];if(n==='n')result+='\n';else if(n==='r')result+='\r';else if(n==='t')result+='\t';else if(n==='b')result+='\b';else if(n==='f')result+='\f';else if(n==='\n'){}else if(n==='\r'){if(s[i+1]==='\n')i++;}else if(/[0-7]/.test(n)){let oct=n;for(let j=0;j<2&&/[0-7]/.test(s[i+1]||'');j++)oct+=s[++i];result+=String.fromCharCode(parseInt(oct,8)&255);}else result+=n;}else if(c==='('){depth++;result+=c;}else if(c===')'){depth--;if(depth)result+=c;}else result+=c;}return [result,i];};
    const lines=[]; let line='';
    const nl=()=>{const s=line.replace(/[ \t]+/g,' ').trim();if(s)lines.push(s);line='';};
    for(const chunk of chunks)for(const bt of chunk.matchAll(/\bBT\b([\s\S]*?)\bET\b/g)){
      const s=bt[1]; let nums=[], arr=false;
      for(let i=0;i<s.length;){
        const ch=s[i];
        if(ch==='('){const [v,ni]=literal(s,i);line+=v;i=ni;continue;}
        if(ch==='<'&&s[i+1]!=='<'){const e=s.indexOf('>',i+1);if(e<0)break;const h=s.slice(i+1,e).replace(/\s/g,'');if(/^(?:[\da-f]{2})+$/i.test(h)){const v=h.match(/../g).map(x=>String.fromCharCode(parseInt(x,16))).join('');if(/^[\x20-\x7e\xa0-\xff\t]*$/.test(v))line+=v;}i=e+1;continue;}
        if(ch==='['){arr=true;i++;continue;} if(ch===']'){arr=false;i++;continue;}
        const num=s.slice(i).match(/^[+-]?(?:\d+\.?\d*|\.\d+)/);
        if(num){const n=+num[0];nums.push(n);if(arr&&n<-180&&!/ $/.test(line))line+=' ';i+=num[0].length;continue;}
        const op=s.slice(i).match(/^(?:[A-Za-z]+\*?|'|")/);
        if(op){const o=op[0];if(o==='Td'||o==='TD'){if(nums.length>=2&&Math.abs(nums[nums.length-1])>0.01)nl();else if(line&&!/ $/.test(line))line+=' ';}else if(o==='T*'||o==="'"||o==='"')nl();nums=[];i+=o.length;continue;}
        i++;
      }
      nl();
    }
    return lines.join('\n');
  }
  function styleInfoOf(files) {
    const sx=utf8.decode(files['xl/styles.xml']||new Uint8Array()),formats={};for(const m of sx.matchAll(/<(?:\w+:)?numFmt\b([^>]*)\/?\s*>/g))formats[+xmlAttr(m[1],'numFmtId')]=xmlAttr(m[1],'formatCode');
    const xfs=[...((sx.match(/<(?:\w+:)?cellXfs\b[^>]*>([\s\S]*?)<\/(?:\w+:)?cellXfs>/)||[])[1]||'').matchAll(/<(?:\w+:)?xf\b([^>]*?)(?:\/>|>)/g)].map(m=>+(xmlAttr(m[1],'numFmtId')||0));
    return {formats,xfs};
  }
  async function read(arg) {
    arg=arg||{};const name=arg.name||'file', ext=name.split('.').pop().toLowerCase();let buf=arg.buf;if(!buf&&arg.b64)buf=fromB64(arg.b64);if(!buf)throw new Error('Falta el contenido del archivo');buf=bytes(buf);
    if(ext==='csv'){const parsed=csvParse(utf8.decode(buf).replace(/^\uFEFF/,''));return {kind:'csv',sheets:[{name:'csv',rows:parsed.rows.map(r=>r.map(v=>({v,t:'s',f:''}))),maxR:parsed.rows.length,maxC:Math.max(0,...parsed.rows.map(r=>r.length)),merges:[]}],text:'',paras:[],delim:parsed.delim};}
    if(ext==='xlsx'||ext==='xlsm'){
      const files=await unzip(buf), strings=[];if(files['xl/sharedStrings.xml'])for(const si of utf8.decode(files['xl/sharedStrings.xml']).matchAll(/<(?:\w+:)?si\b[^>]*?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?si>)/g))strings.push(runsText(si[1]));
      const styleInfo=styleInfoOf(files), sheets=workbookSheets(files).map(s=>{const x=parseXlsxSheet(utf8.decode(files[s.path]||new Uint8Array()),strings,styleInfo,s.name,s.path);if(s.state&&s.state!=='visible')x.hidden=true;return x;});
      let styles=null;try{styles=sheetStyles(files);}catch(_){styles=null;}
      return {kind:'xlsx',sheets,text:'',paras:[],files,styles};
    }
    if(ext==='docx'){
      const files=await unzip(buf),xml=utf8.decode(files['word/document.xml']||new Uint8Array()), paragraphs=[];
      for(const p of xml.matchAll(/<w:p\b[^>]*>([\s\S]*?)<\/w:p>/g))paragraphs.push([...p[1].matchAll(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g)].map(m=>dec(m[1])).join(''));
      const tables=[...xml.matchAll(/<w:tbl\b[^>]*>([\s\S]*?)<\/w:tbl>/g)].map(tb=>[...tb[1].matchAll(/<w:tr\b[^>]*>([\s\S]*?)<\/w:tr>/g)].map(tr=>[...tr[1].matchAll(/<w:tc\b[^>]*>([\s\S]*?)<\/w:tc>/g)].map(tc=>[...tc[1].matchAll(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g)].map(m=>dec(m[1])).join(''))));
      const text=paragraphs.filter(Boolean).join('\n')+(tables.length?'\n'+tables.map(tb=>tb.map(r=>r.join(' | ')).join('\n')).join('\n'):'');let blocks=[];try{blocks=docxBlocks(xml);}catch(_){blocks=[];}return {kind:'docx',sheets:[],text,paras:paragraphs.filter(Boolean),tables,blocks};
    }
    if(ext==='pdf'){const text=await parsePdf(buf);return {kind:'pdf',sheets:[],text,paras:text?text.split('\n'):[],raw:buf};}
    throw new Error('Tipo de archivo no compatible: '+ext);
  }
  function norm(s) { return String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,''); }
  function autoMap(interp,sources) {
    sources=sources||{};const map={fields:{},tables:{}};
    for(const f of interp.fields||[]){const src=(sources.fields||[]).find(x=>f.concept&&x.concept===f.concept)||(sources.fields||[]).find(x=>norm(x.label)===norm(f.name));map.fields[f.id]=src?src.k:'';}
    for(const table of interp.tables||[]){const src=(sources.tables||[]).find(x=>table.concept&&x.concept===table.concept)||(sources.tables||[]).find(x=>norm(x.label)===norm(table.name));const target={src:src?src.k:'',cols:{}};for(const col of table.cols||[]){const c=src&&(src.cols||[]).find(x=>col.concept&&x.concept===col.concept)||(src&&(src.cols||[]).find(x=>norm(x.label)===norm(col.name)));target.cols[col.id]=c?c.k:'';}map.tables[table.id]=target;}
    return map;
  }
  // Datos para fill: los campos/columnas sin correspondencia (clave vacía) no se incluyen, así fill conserva
  // el valor de la plantilla en los campos y deja vacías esas columnas en las filas escritas de la tabla.
  function apply(interp,map,values) {
    map=map||{};values=values||{};const data={fields:{},tables:{}};
    for(const f of interp.fields||[]){const key=map.fields?.[f.id]||'';if(!key)continue;data.fields[f.id]=key.startsWith('=')?key.slice(1):(values.fields?.[key]??'');}
    for(const table of interp.tables||[]){const m=map.tables?.[table.id]||{};if(!m.src)continue;const rows=values.tables?.[m.src];data.tables[table.id]=(Array.isArray(rows)?rows:[]).map(row=>{const out={};for(const col of table.cols||[]){const key=m.cols?.[col.id]||'';if(!key)continue;out[col.id]=key.startsWith('=')?key.slice(1):(row?.[key]??'');}return out;});}
    return data;
  }
  // ===== VALORES CON TIPO =====
  // Fecha → serial Excel (admite Date, número serial, ISO yyyy-mm-dd[Thh:mm[:ss]] y dd/mm/yyyy); NaN si no es fecha.
  function excelSerial(v) {
    const ser=(y,mo,d,h=0,mi=0,s=0)=>{const dt=new Date(Date.UTC(y,mo-1,d));if(dt.getUTCFullYear()!==+y||dt.getUTCMonth()!==mo-1||dt.getUTCDate()!==+d)return NaN;return (Date.UTC(y,mo-1,d)-Date.UTC(1899,11,30))/86400000+(h*3600+mi*60+s)/86400;};
    if(v instanceof Date)return Number.isNaN(v.getTime())?NaN:ser(v.getFullYear(),v.getMonth()+1,v.getDate(),v.getHours(),v.getMinutes(),v.getSeconds());
    if(typeof v==='number')return Number.isFinite(v)?v:NaN;
    const s=String(v??'').trim();let m=s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ](\d{1,2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/);
    if(m)return ser(+m[1],+m[2],+m[3],+(m[4]||0),+(m[5]||0),+(m[6]||0));
    m=s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/);if(m)return ser(+m[3],+m[2],+m[1]);
    return NaN;
  }
  // Número desde texto: '1.234,56', '1,234.56', '12,5%', '€ 100', '-3'; percent divide entre 100 si trae '%'.
  function toNumber(v,percent) {
    if(typeof v==='number')return v;if(typeof v==='boolean'||v==null)return NaN;
    let s=String(v).replace(/[\s ]/g,'').replace(/^[€$]|[€$]$/g,'');const pct=/%$/.test(s);if(pct)s=s.slice(0,-1);
    if(!/^[+-]?[\d.,]*\d[\d.,]*$/.test(s))return NaN;
    const lc=s.lastIndexOf(','),ld=s.lastIndexOf('.');
    if(lc>=0&&ld>=0)s=lc>ld?s.replace(/\./g,'').replace(',','.'):s.replace(/,/g,'');
    else if(lc>=0)s=(s.match(/,/g).length>1)?s.replace(/,/g,''):s.replace(',','.');
    else if((s.match(/\./g)||[]).length>1)s=s.replace(/\./g,'');
    const n=Number(s);return pct&&Number.isFinite(n)?n/100:n;
  }
  const PURE_NUM=/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/, ISO_DATE=/^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/;
  const isoOf = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  // Decide qué se escribe: {k:'e'} vacío, {k:'n',v}, {k:'d',v:serial}, {k:'b',v}, {k:'s',v}. fmt = formato de la celda destino.
  function coerce(val,type,fmt) {
    if(val===null||val===undefined||val==='')return {k:'e'};
    const text=()=>({k:'s',v:val instanceof Date?isoOf(val):String(val)});
    if(type==='text')return text();
    if(type==='date'){const n=excelSerial(val);return Number.isFinite(n)?{k:'d',v:n}:text();}
    if(type==='number'||type==='percent'){const n=toNumber(val,type==='percent');return Number.isFinite(n)?{k:'n',v:n}:text();}
    if(typeof val==='number')return Number.isFinite(val)?(fmt.date?{k:'d',v:val}:{k:'n',v:val}):text();
    if(typeof val==='boolean')return {k:'b',v:val};
    if(val instanceof Date){const n=excelSerial(val);return Number.isFinite(n)?{k:'d',v:n}:text();}
    const s=String(val).trim();
    if(PURE_NUM.test(s))return {k:'n',v:Number(s)};
    if(fmt.date&&(ISO_DATE.test(s)||/^\d{1,2}[\/.-]\d{1,2}[\/.-]\d{4}$/.test(s))){const n=excelSerial(s);if(Number.isFinite(n))return {k:'d',v:n};}
    if(fmt.num){const n=toNumber(s,/%$/.test(s));if(Number.isFinite(n))return {k:'n',v:n};}
    return text();
  }
  const csvVal = v => v instanceof Date ? isoOf(v) : (v===null||v===undefined ? '' : String(v));
  function escapeXml(s) { return String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
  function attrsXml(attrs) { return Object.entries(attrs).map(([k,v]) => ` ${k}="${escapeXml(v)}"`).join(''); }
  // ===== REFERENCIAS EN FÓRMULAS =====
  // Recorre referencias A1, rangos, filas (5:7) y columnas (A:C) con prefijo de hoja opcional, fuera de las cadenas "…";
  // no confunde nombres de función con dígitos (LOG10(, ATAN2() ni nombres definidos/tablas.
  const REF_RE=/(^|[^\p{L}\p{N}_.$'!\[\]])((?:'(?:[^']|'')+'|[\p{L}_][\p{L}\p{N}_.]*)!)?(\$?[A-Z]{1,3}\$?\d+(?::\$?[A-Z]{1,3}\$?\d+)?|\$?\d+:\$?\d+|\$?[A-Z]{1,3}:\$?[A-Z]{1,3})(?![\p{L}\p{N}_(\[!.])/gu;
  function mapRefs(text,fn) {
    return String(text??'').split(/("(?:[^"]|"")*")/).map((seg,i)=>i%2?seg:seg.replace(REF_RE,(all,lead,pre,tok)=>{
      const sheet=pre?pre.slice(0,-1).replace(/^'([\s\S]*)'$/,(_,x)=>x).replace(/''/g,"'"):null;
      const pts=tok.split(':').map(p=>{const m=p.match(/^(\$?)([A-Z]*)(\$?)(\d*)$/);return m[2]?{cA:m[1],c:colNum(m[2]),rA:m[3],r:m[4]?+m[4]:null}:{cA:'',c:null,rA:m[1]||m[3],r:+m[4]};});
      if(pts.some(p=>(p.c!=null&&p.c>16384)||(p.r!=null&&(p.r<1||p.r>1048576))))return all;
      if(fn(pts,sheet)===false)return all;
      return lead+(pre||'')+pts.map(p=>(p.c!=null?p.cA+colName(p.c):'')+(p.r!=null?p.rA+p.r:'')).join(':');
    })).join('');
  }
  const sameSheet=(a,b)=>String(a).toLowerCase()===String(b).toLowerCase();
  // Inserción de filas: refs ≥ at bajan delta; con expandFrom, un rango que contiene la fila modelo y termina en at-1 se amplía.
  function shiftRefs(text,at,delta,expandFrom,sheetOk) {
    return mapRefs(text,(pts,sheet)=>{
      if(sheetOk&&!sheetOk(sheet))return false;
      if(pts.length===1){if(pts[0].r!=null&&pts[0].r>=at)pts[0].r+=delta;return;}
      const [p,q]=pts;if(p.r==null||q.r==null)return;const r1=p.r,r2=q.r;
      if(r1>=at)p.r+=delta;
      if(r2>=at)q.r+=delta;else if(expandFrom&&r2===at-1&&r1<=expandFrom&&r2>=expandFrom)q.r+=delta;
    });
  }
  // Fórmula compartida → fórmula propia de la celda hija (refs relativas desplazadas dr filas y dc columnas).
  function translateFormula(text,dr,dc) { return mapRefs(text,pts=>{for(const p of pts){if(p.c!=null&&!p.cA)p.c+=dc;if(p.r!=null&&!p.rA)p.r+=dr;}}); }
  // Cambia un atributo de las etiquetas indicadas (ref, sqref…) con una función.
  function fixAttr(xml,tag,attr,fn) { return xml.replace(new RegExp(`(<(?:\\w+:)?${tag}\\b[^>]*?\\s${attr}=")([^"]*)(")`,'g'),(all,a,v,z)=>a+escapeXml(fn(dec(v)))+z); }
  // Cambia el texto de elementos <tag>…</tag> (no autocerrados).
  function fixText(xml,tag,fn) { return xml.replace(new RegExp(`(<(?:\\w+:)?${tag}\\b[^>]*?(?<!\\/)>)([\\s\\S]*?)(<\\/(?:\\w+:)?${tag}>)`,'g'),(all,a,v,z)=>a+escapeXml(fn(dec(v)))+z); }
  // ===== MODELO DE HOJA =====
  // La hoja se edita como filas/celdas; el contenido interno de las celdas no tocadas se conserva tal cual.
  const F_RE=/<(?:\w+:)?f\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?f>)/;
  function sheetModel(xml) {
    xml=String(xml).replace(/<((?:\w+:)?)sheetData\b([^>]*?)\s*\/>/,(all,p,a)=>`<${p}sheetData${a}></${p}sheetData>`);
    const m=xml.match(/<((?:\w+:)?)sheetData\b[^>]*>([\s\S]*?)<\/(?:\w+:)?sheetData>/);if(!m)throw new Error('La hoja no contiene sheetData');
    const open=m[0].match(/^<[^>]*>/)[0], close=m[0].match(/<\/[^>]*>$/)[0];
    const model={pfx:m[1],pre:xml.slice(0,m.index)+open,post:close+xml.slice(m.index+m[0].length),rows:parseRowsXml(m[2])};
    expandShared(model);return model;
  }
  // Expande las fórmulas compartidas (maestra con ref + hijas <f t="shared" si="n"/>) a fórmulas normales,
  // así insertar filas o escribir sobre la maestra no deja hijas huérfanas.
  function expandShared(model) {
    const masters={}, p=model.pfx;
    for(const row of model.rows)for(const cell of row.cells){const f=cell.inner.match(F_RE);if(!f)continue;const a=parseAttrs(f[1]);if(a.t==='shared'&&a.ref&&f[2]!=null&&f[2].trim()!=='')masters[a.si]={text:dec(f[2]),r:row.r,c:cell.c};}
    for(const row of model.rows)for(const cell of row.cells){const f=cell.inner.match(F_RE);if(!f)continue;const a=parseAttrs(f[1]);if(a.t!=='shared')continue;const ms=masters[a.si];if(!ms)continue;
      const text=ms.r===row.r&&ms.c===cell.c?ms.text:translateFormula(ms.text,row.r-ms.r,cell.c-ms.c);cell.inner=cell.inner.replace(F_RE,()=>`<${p}f>${escapeXml(text)}</${p}f>`);}
  }
  const hasFormula = cell => /<(?:\w+:)?f\b/.test(cell.inner);
  const hasContent = cell => hasFormula(cell) || xmlText(cell.inner).trim()!=='';
  function serializeModel(model) {
    const p=model.pfx;let minR=Infinity,maxR=0,minC=Infinity,maxC=0;
    const body=model.rows.sort((a,b)=>a.r-b.r).map(row=>{
      const ra={r:String(row.r),...row.attrs};delete ra.spans;
      const cells=row.cells.sort((a,b)=>a.c-b.c).map(cell=>{minR=Math.min(minR,row.r);maxR=Math.max(maxR,row.r);minC=Math.min(minC,cell.c);maxC=Math.max(maxC,cell.c);const a=attrsXml({r:cellRef(cell.c,row.r),...cell.attrs});return cell.inner?`<${p}c${a}>${cell.inner}</${p}c>`:`<${p}c${a}/>`;}).join('');
      return cells?`<${p}row${attrsXml(ra)}>${cells}</${p}row>`:`<${p}row${attrsXml(ra)}/>`;
    }).join('');
    const pre=maxR?fixAttr(model.pre,'dimension','ref',()=>cellRef(minC,minR)+(maxR>minR||maxC>minC?':'+cellRef(maxC,maxR):'')):model.pre;
    return pre+body+model.post;
  }
  function modelRow(model,r,create) { let row=model.rows.find(x=>x.r===r); if(!row&&create){row={r,attrs:{},cells:[]};model.rows.push(row);} return row; }
  // Contexto de relleno: libro descomprimido, hojas, estilos y modelos de hoja abiertos.
  function fillCtx(files) {
    const ctx={files,sheets:workbookSheets(files),styles:styleInfoOf(files),models:{},dateXf:{}};
    ctx.model=path=>ctx.models[path]||(ctx.models[path]=sheetModel(utf8.decode(files[path]||new Uint8Array())));
    return ctx;
  }
  function fmtOf(ctx,s) {
    const id=ctx.styles.xfs[+s||0]||0, code=ctx.styles.formats[id];
    return {date:dateFormat(code,id),num:id!==0&&id!==49&&code!=='@'};
  }
  // Estilo de fecha basado en el estilo actual de la celda (copia su xf con numFmtId 14); se añade a styles.xml una vez.
  function dateStyle(ctx,s) {
    const key=String(+s||0);if(ctx.dateXf[key]!=null)return ctx.dateXf[key];
    let sx=utf8.decode(ctx.files['xl/styles.xml']||new Uint8Array());const cx=sx.match(/<((?:\w+:)?)cellXfs\b([^>]*)>([\s\S]*?)<\/(?:\w+:)?cellXfs>/);if(!cx)return s;
    const list=[...cx[3].matchAll(/<(?:\w+:)?xf\b[^>]*?(?:\/>|>[\s\S]*?<\/(?:\w+:)?xf>)/g)].map(m=>m[0]);
    const base=(list[+key]||`<${cx[1]}xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>`).replace(/\snumFmtId="[^"]*"/,'').replace(/\sapplyNumberFormat="[^"]*"/,'').replace(/^<(?:\w+:)?xf\b/,a=>a+' numFmtId="14" applyNumberFormat="1"');
    const idx=list.length, attrs=cx[2].replace(/\scount="[^"]*"/,'')+` count="${idx+1}"`;
    sx=sx.slice(0,cx.index)+`<${cx[1]}cellXfs${attrs}>${cx[3]}${base}</${cx[1]}cellXfs>`+sx.slice(cx.index+cx[0].length);
    ctx.files['xl/styles.xml']=u8(sx);ctx.styles.xfs[idx]=14;ctx.dateXf[key]=String(idx);return String(idx);
  }
  // Escribe una celda conservando su estilo; quita fórmula y tipo anteriores. Fila/celda inexistente se crea en su sitio.
  function writeCell(ctx,model,c,r,val,type) {
    const row=modelRow(model,r,true);let cell=row.cells.find(x=>x.c===c);if(!cell){cell={c,attrs:{},inner:''};row.cells.push(cell);}
    const p=model.pfx, s=cell.attrs.s, out=coerce(val,type,fmtOf(ctx,s)), attrs=s!=null&&s!==''?{s}:{};
    if(out.k==='e')cell.inner='';
    else if(out.k==='n')cell.inner=`<${p}v>${out.v}</${p}v>`;
    else if(out.k==='d'){if(!fmtOf(ctx,s).date)attrs.s=dateStyle(ctx,s);if(attrs.s==null||attrs.s==='')delete attrs.s;cell.inner=`<${p}v>${out.v}</${p}v>`;}
    else if(out.k==='b'){attrs.t='b';cell.inner=`<${p}v>${out.v?1:0}</${p}v>`;}
    else {attrs.t='inlineStr';cell.inner=`<${p}is><${p}t xml:space="preserve">${escapeXml(out.v)}</${p}t></${p}is>`;}
    cell.attrs=attrs;
  }
  // Fórmulas de las celdas de un modelo (y ref de fórmulas de matriz).
  function shiftModelFormulas(model,fn,refFn) {
    for(const row of model.rows)for(const cell of row.cells)if(hasFormula(cell)){cell.inner=fixText(cell.inner,'f',fn);if(refFn)cell.inner=fixAttr(cell.inner,'f','ref',refFn);}
  }
  // Inserta count filas en at (coordenadas actuales) copiando estilos de la fila modelo, y ajusta todo lo que apunta a filas.
  function insertRows(ctx,sh,at,count,modelRowNum) {
    if(!count)return;
    const model=ctx.model(sh.path), tpl=model.rows.find(r=>r.r===modelRowNum);
    for(const row of model.rows)if(row.r>=at)row.r+=count;
    const ra={...(tpl?.attrs||{})};delete ra.spans;
    for(let i=0;i<count;i++)model.rows.push({r:at+i,attrs:{...ra},cells:(tpl?.cells||[]).map(c=>({c:c.c,attrs:c.attrs.s!=null?{s:c.attrs.s}:{},inner:''}))});
    const own=s=>s==null||sameSheet(s,sh.name), other=s=>s!=null&&sameSheet(s,sh.name);
    const fOwn=x=>shiftRefs(x,at,count,modelRowNum,own), rOwn=x=>shiftRefs(x,at,count,0,null), rExp=x=>shiftRefs(x,at,count,modelRowNum,null);
    shiftModelFormulas(model,fOwn,rOwn);
    let post=model.post;
    post=fixAttr(post,'mergeCell','ref',rOwn);post=fixAttr(post,'hyperlink','ref',rOwn);post=fixAttr(post,'autoFilter','ref',rExp);
    post=fixAttr(post,'conditionalFormatting','sqref',rExp);post=fixAttr(post,'dataValidation','sqref',rExp);
    for(const tag of ['formula','formula1','formula2'])post=fixText(post,tag,fOwn);
    model.post=post;
    // Otras hojas: solo referencias con el prefijo de esta hoja.
    for(const s2 of ctx.sheets){if(s2.path===sh.path)continue;if(!ctx.models[s2.path]){const x=utf8.decode(ctx.files[s2.path]||new Uint8Array());if(!/<(?:\w+:)?f\b/.test(x)||!x.includes('!'))continue;}shiftModelFormulas(ctx.model(s2.path),x=>shiftRefs(x,at,count,modelRowNum,other));}
    // Nombres definidos: cada uno por separado, solo los que apuntan a esta hoja.
    if(ctx.files['xl/workbook.xml'])ctx.files['xl/workbook.xml']=u8(fixText(utf8.decode(ctx.files['xl/workbook.xml']),'definedName',x=>shiftRefs(x,at,count,modelRowNum,other)));
    // Tablas de la hoja (xl/tables/*.xml vía worksheets/_rels): ref y autoFilter.
    const relPath=sh.path.replace(/([^/]+)$/,(_,f)=>`_rels/${f}.rels`), dir=sh.path.replace(/\/[^/]+$/,'');
    if(ctx.files[relPath])for(const x of utf8.decode(ctx.files[relPath]).matchAll(/<(?:\w+:)?Relationship\b([^>]*)>/g)){
      if(!/\/table$/.test(xmlAttr(x[1],'Type'))||/External/i.test(xmlAttr(x[1],'TargetMode')))continue;const part=normalizePart(dir,xmlAttr(x[1],'Target'));if(!ctx.files[part])continue;
      let tx=utf8.decode(ctx.files[part]);tx=fixAttr(tx,'table','ref',rExp);tx=fixAttr(tx,'autoFilter','ref',rExp);tx=fixAttr(tx,'sortState','ref',rExp);ctx.files[part]=u8(tx);
    }
  }
  // Busca valores por id y, si no está, por concepto.
  const hasKey = (o,k) => o!=null&&k!=null&&k!==''&&Object.prototype.hasOwnProperty.call(o,k);
  const pickVal = (o,x) => hasKey(o,x.id)?[true,o[x.id]]:(hasKey(o,x.concept)?[true,o[x.concept]]:[false]);
  const cellParts = ref => { const m=String(ref||'').replace(/^.*!/,'').replace(/\$|\s/g,'').toUpperCase().match(/^([A-Z]{1,3})(\d+)$/); return m?{c:colNum(m[1]),r:+m[2]}:null; };
  // Zona libre de una tabla (coordenadas originales): la fila modelo (firstRow) y las siguientes vacías o de ejemplo.
  // Filas de ejemplo = contiguas desde firstRow, con datos SOLO en columnas de la tabla y sin fórmulas.
  // at = primera fila posterior con otro contenido (null si no hay nada debajo: espacio ilimitado).
  function freeZone(first,cols,rowCells,calc) {
    const rows=[...rowCells.keys()].filter(r=>r>=first).sort((a,b)=>a-b), examples=[];let contiguous=true,prev=first-1;
    for(const r of rows){
      const cells=rowCells.get(r).filter(c=>c.content);
      if(r>prev+1&&r>first)contiguous=false;prev=r;
      if(!cells.length){if(r>first)contiguous=false;continue;}
      if(r===first){examples.push(r);continue;}
      if(contiguous&&cells.every(c=>cols.has(c.c)&&(!c.formula||(calc&&calc.has(c.c))))){examples.push(r);continue;}
      return {at:r,examples};
    }
    return {at:null,examples};
  }
  async function fill(interp,data) {
    if(!interp?.file)throw new Error('Falta el archivo de la plantilla');const kind=interp.file.kind;if(kind==='pdf'||kind==='docx')throw new Error('Este tipo de archivo solo se interpreta, no se rellena');
    const source=fromB64(interp.file.b64);data=data||{};const fields=data.fields||{}, tables=data.tables||{};
    if(kind==='csv'){
      const parsed=await read({name:interp.file.name,buf:source}), sh=parsed.sheets[0], matrix=sh.rows.map(r=>{const a=[];for(let i=0;i<sh.maxC;i++)a[i]=r?.[i]?.v??'';return a;});
      const targets=[];
      for(const tb of interp.tables||[]){const [has,rows]=pickVal(tables,tb);if(!has||!Array.isArray(rows))continue;const first=Math.max(1,+tb.firstRow||1),cols=new Set((tb.cols||[]).map(c=>colNum(String(c.col||'').toUpperCase())));
        const rc=new Map();matrix.forEach((row,i)=>rc.set(i+1,row.map((v,j)=>({c:j+1,content:String(v??'')!=='',formula:false}))));
        const z=freeZone(first,cols,rc);targets.push({tb,rows,first,cols,examples:z.examples,at:z.at,insert:z.at==null?0:Math.max(0,rows.length-(z.at-first))});}
      for(const x of [...targets].filter(x=>x.insert).sort((a,b)=>b.at-a.at)){while(matrix.length<x.at-1)matrix.push([]);matrix.splice(x.at-1,0,...Array.from({length:x.insert},()=>[]));}
      const shift=r=>r+targets.filter(x=>x.insert&&x.at<=r).reduce((n,x)=>n+x.insert,0);
      const put=(r,c,v)=>{while(matrix.length<r)matrix.push([]);const row=matrix[r-1];while(row.length<c-1)row.push('');row[c-1]=csvVal(v);};
      for(const x of targets){const base=shift(x.first);x.rows.forEach((row,i)=>{for(const col of x.tb.cols||[]){const c=colNum(String(col.col||'').toUpperCase());if(c<1)continue;const [has,v]=pickVal(row||{},col);put(base+i,c,has?v:'');}});
        for(const r of x.examples)if(r>=x.first+x.rows.length)for(const c of x.cols)if(c>0)put(shift(r),c,'');}
      for(const f of interp.fields||[]){if(!f.cell||(f.sheet&&f.sheet!=='csv'))continue;const [has,v]=pickVal(fields,f);const p=cellParts(f.cell);if(has&&p)put(shift(p.r),p.c,v);}
      const width=Math.max(0,...matrix.map(r=>r.length));
      const delim=parsed.delim||',';const quote=v=>{v=String(v??'');return v.includes(delim)||/["\r\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v;};
      return {name:interp.file.name,blob:new Blob([matrix.map(r=>{const a=r.slice();while(a.length<width)a.push('');return a.map(quote).join(delim);}).join('\r\n')],{type:CSV_TYPE})};
    }
    if(kind!=='xlsx')throw new Error('Tipo de archivo no compatible');
    const files=await unzip(source), ctx=fillCtx(files), targets=[];
    // Zona libre e inserciones de cada tabla, calculadas sobre el estado original.
    for(const tb of interp.tables||[]){
      const sh=ctx.sheets.find(s=>s.name===tb.sheet);if(!sh)continue;const [has,rows]=pickVal(tables,tb);if(!has||!Array.isArray(rows))continue;
      const model=ctx.model(sh.path), first=Math.max(1,+tb.firstRow||1), cols=new Set((tb.cols||[]).map(c=>colNum(String(c.col||'').toUpperCase())).filter(c=>c>0));
      const rc=new Map(model.rows.map(r=>[r.r,r.cells.map(c=>({c:c.c,content:hasContent(c),formula:hasFormula(c)}))]));
      // columnas calculadas: con fórmula en la fila modelo; si no llega valor, las filas escritas copian la fórmula
      const fr=model.rows.find(r=>r.r===first),calc=new Set();for(const c of cols){const cell=fr&&fr.cells.find(x=>x.c===c);if(cell&&hasFormula(cell))calc.add(c);}
      const z=freeZone(first,cols,rc,calc);targets.push({tb,sh,rows,first,cols,calc,examples:z.examples,at:z.at,insert:z.at==null?0:Math.max(0,rows.length-(z.at-first))});
    }
    // Inserta de abajo arriba para que los 'at' originales sigan valiendo.
    for(const x of [...targets].filter(x=>x.insert).sort((a,b)=>b.at-a.at))insertRows(ctx,x.sh,x.at,x.insert,x.first);
    const shift=(name,r)=>r+targets.filter(x=>x.insert&&x.sh.name===name&&x.at<=r).reduce((n,x)=>n+x.insert,0);
    // Filas de tabla: columnas sin dato quedan vacías en todas las filas escritas; ejemplos sobrantes se vacían (con estilo).
    for(const x of targets){
      const model=ctx.model(x.sh.path), base=shift(x.sh.name,x.first);
      const calcF={};const br=modelRow(model,base);for(const c of x.calc){const cell=br&&br.cells.find(y=>y.c===c),f=cell&&cell.inner.match(F_RE);if(f&&f[2]!=null)calcF[c]=dec(f[2]);}
      x.rows.forEach((row,i)=>{for(const col of x.tb.cols||[]){const c=colNum(String(col.col||'').toUpperCase());if(c<1)continue;const [has,v]=pickVal(row||{},col);
        if(calcF[c]!=null&&(!has||v===''||v==null)){if(i===0)continue;const r=modelRow(model,base+i,true);let cell=r.cells.find(y=>y.c===c);if(!cell){cell={c,attrs:{},inner:''};r.cells.push(cell);}const s=cell.attrs.s;cell.attrs=s!=null&&s!==''?{s}:{};cell.inner=`<${model.pfx}f>${escapeXml(translateFormula(calcF[c],i,0))}</${model.pfx}f>`;continue;}
        writeCell(ctx,model,c,base+i,has?v:'',has?col.type:null);}});
      for(const r of x.examples)if(r>=x.first+x.rows.length){const row=modelRow(model,shift(x.sh.name,r));if(row)for(const cell of row.cells)if(x.cols.has(cell.c))writeCell(ctx,model,cell.c,row.r,'',null);}
    }
    for(const f of interp.fields||[]){
      if(!f.cell||f.sheet==null)continue;const [has,v]=pickVal(fields,f);if(!has)continue;const sh=ctx.sheets.find(s=>s.name===f.sheet);const p=cellParts(f.cell);if(!sh||!p)continue;
      writeCell(ctx,ctx.model(sh.path),p.c,shift(sh.name,p.r),v,f.type);
    }
    for(const [path,model] of Object.entries(ctx.models))files[path]=u8(serializeModel(model));
    // Quita la cadena de cálculo y fuerza recálculo al abrir el libro.
    for(const key of Object.keys(files))if(/(?:^|\/)calcChain\.xml$/.test(key))delete files[key];
    const types=utf8.decode(files['[Content_Types].xml']||new Uint8Array()).replace(/<(?:\w+:)?Override\b[^>]*PartName="[^"]*calcChain\.xml"[^>]*\/?\s*>/g,'');if(types)files['[Content_Types].xml']=u8(types);
    for(const key of Object.keys(files))if(/\.rels$/.test(key)){const xml=utf8.decode(files[key]).replace(/<(?:\w+:)?Relationship\b(?=[^>]*calcChain)[^>]*\/?\s*>/g,'');files[key]=u8(xml);}
    if(files['xl/workbook.xml']){
      let wb=utf8.decode(files['xl/workbook.xml']);const p=(wb.match(/<((?:\w+:)?)workbook\b/)||[])[1]||'';
      if(/<(?:\w+:)?calcPr\b/.test(wb))wb=wb.replace(/<((?:\w+:)?)calcPr\b([^>]*?)(\/?)>/,(all,q,a,sl)=>`<${q}calcPr${a.replace(/\s+fullCalcOnLoad\s*=\s*("[^"]*"|'[^']*')/,'').replace(/\s+$/,'')} fullCalcOnLoad="1"${sl}>`);
      else{const tag=`<${p}calcPr fullCalcOnLoad="1"/>`;let done=false;for(const after of ['definedNames','externalReferences','functionGroups','sheets']){const re=new RegExp(`<\\/(?:\\w+:)?${after}>|<(?:\\w+:)?${after}\\b[^>]*\\/>`);const m=wb.match(re);if(m){const i=m.index+m[0].length;wb=wb.slice(0,i)+tag+wb.slice(i);done=true;break;}}if(!done)wb=wb.replace(/<\/(?:\w+:)?workbook>/,a=>tag+a);}
      files['xl/workbook.xml']=u8(wb);
    }
    const blob=await zip(files,XLSX_TYPE);return {name:interp.file.name,blob};
  }
  // ===== ESTILOS DE EXCEL (vista con formato) =====
  // Colores de tema en el orden que usan los estilos (0=lt1, 1=dk1, 2=lt2, 3=dk2, 4-9=accent1-6, 10=hlink, 11=folHlink).
  const THEME_DEFAULT=['FFFFFF','000000','E7E6E6','44546A','4472C4','ED7D31','A5A5A5','FFC000','5B9BD5','70AD47','0563C1','954F72'];
  const INDEXED='000000,FFFFFF,FF0000,00FF00,0000FF,FFFF00,FF00FF,00FFFF,000000,FFFFFF,FF0000,00FF00,0000FF,FFFF00,FF00FF,00FFFF,800000,008000,000080,808000,800080,008080,C0C0C0,808080,9999FF,993366,FFFFCC,CCFFFF,660066,FF8080,0066CC,CCCCFF,000080,FF00FF,FFFF00,00FFFF,800080,800000,008080,0000FF,00CCFF,CCFFFF,CCFFCC,FFFF99,99CCFF,FF99CC,CC99FF,FFCC99,3366FF,33CCCC,99CC00,FFCC00,FF9900,FF6600,666699,969696,003366,339966,003300,333300,993300,993366,333399,333333'.split(',');
  function tintHex(hex,tint) {
    if(!tint)return hex;
    const [r,g,b]=[0,2,4].map(i=>parseInt(hex.slice(i,i+2),16)/255),mx=Math.max(r,g,b),mn=Math.min(r,g,b);let h=0,s=0,l=(mx+mn)/2;
    if(mx!==mn){const d=mx-mn;s=l>.5?d/(2-mx-mn):d/(mx+mn);h=(mx===r?(g-b)/d+(g<b?6:0):mx===g?(b-r)/d+2:(r-g)/d+4)/6;}
    l=tint<0?l*(1+tint):l*(1-tint)+tint;
    const f=(p,q,x)=>{if(x<0)x+=1;if(x>1)x-=1;return x<1/6?p+(q-p)*6*x:x<1/2?q:x<2/3?p+(q-p)*(2/3-x)*6:p;};
    let out;if(!s)out=[l,l,l];else{const q=l<.5?l*(1+s):l+s-l*s,p=2*l-q;out=[f(p,q,h+1/3),f(p,q,h),f(p,q,h-1/3)];}
    return out.map(x=>Math.round(Math.min(1,Math.max(0,x))*255).toString(16).padStart(2,'0')).join('').toUpperCase();
  }
  function themeColors(files) {
    const x=utf8.decode(files['xl/theme/theme1.xml']||new Uint8Array()),cs=(x.match(/<(?:\w+:)?clrScheme\b[^>]*>([\s\S]*?)<\/(?:\w+:)?clrScheme>/)||[])[1];
    if(!cs)return THEME_DEFAULT.slice();
    const get=(tag,i)=>{const m=cs.match(new RegExp(`<(?:\\w+:)?${tag}\\b[^>]*>([\\s\\S]*?)<\\/(?:\\w+:)?${tag}>`));const first=m&&(m[1].match(/<(?:\w+:)?(?:srgbClr|sysClr)\b[^>]*>/)||[])[0];if(!first)return THEME_DEFAULT[i];const v=xmlAttr(first,'lastClr')||xmlAttr(first,'val');return /^[0-9a-f]{6}$/i.test(v)?v.toUpperCase():THEME_DEFAULT[i];};
    return ['lt1','dk1','lt2','dk2','accent1','accent2','accent3','accent4','accent5','accent6','hlink','folHlink'].map(get);
  }
  // <color rgb|theme|indexed tint/> → '#RRGGBB' o null (automático).
  function colorOf(tag,theme) {
    if(!tag)return null;const a=parseAttrs(tag);if(a.auto==='1'||a.auto==='true')return null;let hex=null;
    if(a.rgb)hex=a.rgb.slice(-6);else if(a.theme!=null&&a.theme!=='')hex=theme[+a.theme]||null;else if(a.indexed!=null&&a.indexed!=='')hex=INDEXED[+a.indexed]||null;
    if(!hex||!/^[0-9a-f]{6}$/i.test(hex))return null;return '#'+tintHex(hex.toUpperCase(),+a.tint||0);
  }
  // styles.xml completo: fuentes, rellenos, bordes, formatos y cellXfs (con alineación).
  function sheetStyles(files) {
    const sx=utf8.decode(files['xl/styles.xml']||new Uint8Array()),theme=themeColors(files);
    const section=tag=>(sx.match(new RegExp(`<(?:\\w+:)?${tag}\\b[^>]*>([\\s\\S]*?)<\\/(?:\\w+:)?${tag}>`))||[])[1]||'';
    const items=(body,tag)=>[...body.matchAll(new RegExp(`<(?:\\w+:)?${tag}\\b([^>]*?)(?:\\/>|>([\\s\\S]*?)<\\/(?:\\w+:)?${tag}>)`,'g'))].map(m=>({a:parseAttrs(m[1]),in:m[2]||''}));
    const child=(s,tag)=>{const m=String(s).match(new RegExp(`<(?:\\w+:)?${tag}\\b([^>]*?)(?:\\/>|>([\\s\\S]*?)<\\/(?:\\w+:)?${tag}>)`));return m?{a:parseAttrs(m[1]),in:m[2]||'',raw:m[0]}:null;};
    const on=(s,tag)=>{const c=child(s,tag);return !!c&&!/^(0|false|none)$/i.test(c.a.val||'');};
    const colorIn=s=>{const m=String(s||'').match(/<(?:\w+:)?(?:color|fgColor)\b[^>]*\/?>/);return m?colorOf(m[0],theme):null;};
    const formats={};for(const m of sx.matchAll(/<(?:\w+:)?numFmt\b([^>]*)\/?\s*>/g))formats[+xmlAttr(m[1],'numFmtId')]=xmlAttr(m[1],'formatCode');
    const fonts=items(section('fonts'),'font').map(f=>{const sz=child(f.in,'sz'),nm=child(f.in,'name'),u=child(f.in,'u'),col=child(f.in,'color');return {b:on(f.in,'b'),i:on(f.in,'i'),u:!!u&&!/^none$/i.test(u.a.val||''),strike:on(f.in,'strike'),sz:sz?+sz.a.val||11:11,name:nm?nm.a.val:'',color:col?colorOf(col.raw,theme):null};});
    const fills=items(section('fills'),'fill').map(f=>{const p=child(f.in,'patternFill');if(p){const type=p.a.patternType||(p.in?'solid':'none');if(type==='none'||type==='gray125')return {bg:null};const fg=child(p.in,'fgColor'),bg=child(p.in,'bgColor');return {bg:(fg&&colorOf(fg.raw,theme))||(bg&&colorOf(bg.raw,theme))||null};}const g=child(f.in,'gradientFill');return {bg:g?colorIn(g.in):null};});
    const side=(s,tag)=>{const c=child(s,tag);if(!c||!c.a.style||c.a.style==='none')return null;return {style:c.a.style,color:colorIn(c.in)||'#000000'};};
    const borders=items(section('borders'),'border').map(b=>({l:side(b.in,'left')||side(b.in,'start'),r:side(b.in,'right')||side(b.in,'end'),t:side(b.in,'top'),b:side(b.in,'bottom')}));
    const xfs=items(section('cellXfs'),'xf').map(x=>{const al=child(x.in,'alignment'),a=al?al.a:{};return {numFmtId:+x.a.numFmtId||0,fontId:+x.a.fontId||0,fillId:+x.a.fillId||0,borderId:+x.a.borderId||0,h:a.horizontal||'',v:a.vertical||'',wrap:a.wrapText==='1'||a.wrapText==='true',indent:+a.indent||0};});
    return {formats,fonts,fills,borders,xfs,theme};
  }

  // ===== FORMATO DE NÚMEROS Y FECHAS (como Excel, es-ES / en) =====
  const BUILTIN_FMT={0:'General',1:'0',2:'0.00',3:'#,##0',4:'#,##0.00',9:'0%',10:'0.00%',11:'0.00E+00',12:'# ?/?',13:'# ??/??',14:'dd/mm/yyyy',15:'d-mmm-yy',16:'d-mmm',17:'mmm-yy',18:'h:mm AM/PM',19:'h:mm:ss AM/PM',20:'h:mm',21:'h:mm:ss',22:'dd/mm/yyyy h:mm',37:'#,##0 ;(#,##0)',38:'#,##0 ;[Red](#,##0)',39:'#,##0.00;(#,##0.00)',40:'#,##0.00;[Red](#,##0.00)',41:'_-* #,##0_-;-* #,##0_-;_-* "-"_-;_-@_-',42:'_-* #,##0 "€"_-;-* #,##0 "€"_-;_-* "-" "€"_-;_-@_-',43:'_-* #,##0.00_-;-* #,##0.00_-;_-* "-"??_-;_-@_-',44:'_-* #,##0.00 "€"_-;-* #,##0.00 "€"_-;_-* "-"?? "€"_-;_-@_-',45:'mm:ss',46:'[h]:mm:ss',47:'mm:ss.0',48:'##0.0E+0',49:'@'};
  const FMT_COLORS={black:'#000000',blue:'#0000FF',cyan:'#00FFFF',green:'#00FF00',magenta:'#FF00FF',red:'#FF0000',white:'#FFFFFF',yellow:'#FFFF00'};
  const MONTHS={es:['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'],en:['January','February','March','April','May','June','July','August','September','October','November','December']};
  const WDAYS={es:['domingo','lunes','martes','miércoles','jueves','viernes','sábado'],en:['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday']};
  function fmtCode(styles,s) { const xf=styles&&styles.xfs&&styles.xfs[+s||0];if(!xf)return 'General';const id=xf.numFmtId;return (styles.formats&&styles.formats[id])||BUILTIN_FMT[id]||'General'; }
  function splitSections(code) {
    const out=[];let cur='',q=false,br=false;
    for(let i=0;i<code.length;i++){const ch=code[i];
      if(!q&&!br&&ch==='\\'){cur+=ch+(code[i+1]||'');i++;continue;}
      if(ch==='"'&&!br)q=!q;else if(!q&&ch==='[')br=true;else if(br&&ch===']')br=false;
      if(ch===';'&&!q&&!br){out.push(cur);cur='';continue;}cur+=ch;}
    out.push(cur);return out;
  }
  // Sección → {color, toks:[{l:literal}|{p:placeholder}|{at}|{d:token de fecha}], date}
  function parseSection(sec) {
    let color=null;
    sec=sec.replace(/\[([^\]]*)\]/g,(all,x)=>{const k=x.toLowerCase();if(FMT_COLORS[k]){color=FMT_COLORS[k];return '';}if(/^color\s*\d+$/.test(k)){const n=+k.replace(/\D/g,'');color='#'+(INDEXED[n+7]||'000000');return '';}if(x[0]==='$'){const sym=x.slice(1).split('-')[0];return sym?'"'+sym.replace(/"/g,'')+'"':'';}if(/^(h+|m+|s+)$/i.test(x))return x;return '';});
    const toks=[];const lit=v=>{const last=toks[toks.length-1];if(last&&last.l!=null)last.l+=v;else toks.push({l:v});};
    const bare=sec.replace(/"[^"]*"|\\.|_.|\*./g,'');const date=/[dmyhs]/i.test(bare)&&!/^general$/i.test(bare.trim());
    for(let i=0;i<sec.length;i++){const ch=sec[i];
      if(ch==='"'){const e=sec.indexOf('"',i+1);lit(sec.slice(i+1,e<0?sec.length:e));i=e<0?sec.length:e;continue;}
      if(ch==='\\'){lit(sec[i+1]||'');i++;continue;}
      if(ch==='_'){lit(' ');i++;continue;}
      if(ch==='*'){i++;continue;}
      if(ch==='@'){toks.push({at:true});continue;}
      if(date){const m=sec.slice(i).match(/^(?:yyyy|yy|mmmmm|mmmm|mmm|mm|m|dddd|ddd|dd|d|hh|h|ss|s|am\/pm|a\/p|\.0+)/i);if(m){toks.push({d:m[0]});i+=m[0].length-1;continue;}lit(ch);continue;}
      if(/[0#?.,]/.test(ch)){toks.push({p:ch});continue;}
      if((ch==='E'||ch==='e')&&/[+-]/.test(sec[i+1]||'')){toks.push({p:'E'+sec[i+1]});i++;continue;}
      if(ch==='%'){toks.push({l:'%',pct:true});continue;}
      lit(ch);
    }
    return {color,toks,date,general:/^\s*general\s*$/i.test(bare)};
  }
  function generalNum(v,dsep) {
    if(Number.isInteger(v)&&Math.abs(v)<1e11)return String(v);
    const a=Math.abs(v);let s=a>=1e11||(a<1e-4&&a>0)?v.toExponential(5).replace(/\.?0+e/,'e').replace('e','E'):String(+v.toPrecision(10));
    return s.replace('.',dsep);
  }
  function fmtPattern(val,pat,dsep,gsep) {
    let scale=0;pat=pat.replace(/,+(?=\.|$)/,m=>{scale=m.length;return '';});val/=Math.pow(1000,scale);
    const ei=pat.search(/E[+-]/);
    if(ei>=0){const mp=pat.slice(0,ei),ed=pat.slice(ei+2).replace(/[^0#?]/g,'').length||1;let e=val?Math.floor(Math.log10(Math.abs(val))):0;const m=val/Math.pow(10,e);return fmtPattern(m,mp,dsep,gsep)+'E'+(e<0?'-':'+')+String(Math.abs(e)).padStart(ed,'0');}
    if(pat.includes('/'))return generalNum(val,dsep);
    const dot=pat.indexOf('.'),ip=dot<0?pat:pat.slice(0,dot),fp=dot<0?'':pat.slice(dot+1);
    const group=ip.includes(','),minInt=(ip.match(/0/g)||[]).length,maxDec=(fp.match(/[0#?]/g)||[]).length,minDec=(fp.match(/0/g)||[]).length;
    const f=Math.pow(10,maxDec),r=Math.round(Math.abs(val)*f*(1+Number.EPSILON))/f;
    let i,d;
    if(Math.abs(val)>=1e15){const [m,e]=Math.abs(val).toExponential(14).split('e'),dg=m.replace('.','').replace(/0+$/,'')||'0';i=dg.padEnd(+e+1,'0');d='';}// 15 cifras, como Excel
    else{[i,d]=r.toFixed(maxDec).split('.');d=d||'';}
    while(d.length>minDec&&d.endsWith('0'))d=d.slice(0,-1);d=d.padEnd(minDec,'0');
    if(i==='0'&&!minInt)i='';i=i.padStart(minInt,'0');
    if(group)i=i.replace(/\B(?=(\d{3})+(?!\d))/g,gsep);
    return i+(d?dsep+d:'');
  }
  function fmtSerial(n,toks,lang) {
    const d=new Date(Date.UTC(1899,11,30)+Math.round(n*86400000)),Y=d.getUTCFullYear(),M=d.getUTCMonth(),D=d.getUTCDate(),WD=d.getUTCDay();let h=d.getUTCHours();const mi=d.getUTCMinutes(),sc=d.getUTCSeconds(),msec=d.getUTCMilliseconds();
    const ampm=toks.some(x=>x.d&&/^a/i.test(x.d)),pad=x=>String(x).padStart(2,'0'),ds=toks.filter(x=>x.d);
    if(ampm){var pm=h>=12;h=h%12||12;}
    let out='';
    toks.forEach(x=>{if(x.l!=null){out+=x.l;return;}if(x.p){out+=x.p;return;}if(!x.d)return;const k=x.d.toLowerCase(),idx=ds.indexOf(x);
      const minute=k[0]==='m'&&k.length<=2&&((ds[idx-1]&&/^h/i.test(ds[idx-1].d))||(ds[idx+1]&&/^s/i.test(ds[idx+1].d)));
      if(k==='yyyy')out+=Y;else if(k==='yy')out+=pad(Y%100);
      else if(minute)out+=k==='mm'?pad(mi):mi;
      else if(k==='mmmmm')out+=MONTHS[lang][M][0].toUpperCase();else if(k==='mmmm')out+=MONTHS[lang][M];else if(k==='mmm')out+=MONTHS[lang][M].slice(0,3);else if(k==='mm')out+=pad(M+1);else if(k==='m')out+=M+1;
      else if(k==='dddd')out+=WDAYS[lang][WD];else if(k==='ddd')out+=WDAYS[lang][WD].slice(0,3);else if(k==='dd')out+=pad(D);else if(k==='d')out+=D;
      else if(k==='hh')out+=pad(h);else if(k==='h')out+=h;else if(k==='ss')out+=pad(sc);else if(k==='s')out+=sc;
      else if(k==='am/pm')out+=pm?'PM':'AM';else if(k==='a/p')out+=pm?'P':'A';else if(k[0]==='.')out+=(lang==='en'?'.':',')+String(msec).padStart(3,'0').slice(0,k.length-1);});
    return out;
  }
  // Valor + código de formato → {text, color}. lang: 'es' | 'en'.
  function formatValue(v,code,lang) {
    lang=lang==='en'?'en':'es';const dsep=lang==='en'?'.':',',gsep=lang==='en'?',':'.';
    if(typeof v==='boolean')return {text:v?(lang==='en'?'TRUE':'VERDADERO'):(lang==='en'?'FALSE':'FALSO')};
    let secs=splitSections(String(code||'General'));
    // Fracciones (?/?) y condiciones ([>…], [<…], [=…]) no se imitan: General.
    if(secs.some(x=>/\[[<>=]/.test(x)||(()=>{const b=x.replace(/"[^"]*"|\\.|\[[^\]]*\]/g,'');return /[0#?]\s*\/\s*[0-9#?]/.test(b)&&!/[dmyhs]/i.test(b);})()))secs=['General'];
    if(typeof v!=='number'||!Number.isFinite(v)){
      const s=String(v??''),ts=secs.length>=4?secs[3]:secs.find(x=>x.includes('@'));if(ts==null)return {text:s};
      const p=parseSection(ts);return {text:p.toks.map(x=>x.at?s:x.l!=null?x.l:'').join('')||s,color:p.color};
    }
    let sec=secs[0],val=v,neg=false;
    if(v<0&&secs.length>=2&&secs[1].trim()!==''){sec=secs[1];val=-v;}else if(v<0){neg=true;val=-v;}
    if(v===0&&secs.length>=3)sec=secs[2];
    const p=parseSection(sec);
    if(p.general||!p.toks.length)return {text:(neg?'-':'')+generalNum(val,dsep),color:p.color};
    if(p.date)return {text:fmtSerial(v,p.toks,lang),color:p.color};
    if(p.toks.some(x=>x.pct))val*=100;
    const first=p.toks.findIndex(x=>x.p),last=p.toks.length-1-[...p.toks].reverse().findIndex(x=>x.p);
    if(first<0)return {text:p.toks.map(x=>x.l||'').join(''),color:p.color};
    const pat=p.toks.slice(first,last+1).map(x=>x.p||'').join(''),num=fmtPattern(val,pat,dsep,gsep);
    const pre=p.toks.slice(0,first).map(x=>x.l||'').join(''),post=p.toks.slice(last+1).map(x=>x.l||'').join('');
    const isZero=!/[1-9]/.test(num);
    return {text:((neg&&!isZero?'-':'')+pre+num+post).replace(/^\s+|\s+$/g,''),color:p.color};
  }
  // Texto visible de una celda (val = valor calculado, si se pasa).
  function cellText(cell,styles,lang,val) {
    if(!cell)return {text:''};let v=val!==undefined?val:cell.v;if(v===''||v==null)return {text:''};
    if(cell.t==='e'&&val===undefined)return {text:String(v)};
    if(val===undefined&&cell.t==='d')v=cell.n!=null?cell.n:excelSerial(cell.v);
    if(!styles)return {text:typeof v==='number'?generalNum(v,lang==='en'?'.':','):String(v)};
    return formatValue(v,fmtCode(styles,cell.s),lang);
  }

  // ===== CÁLCULO BÁSICO DE FÓRMULAS (para «Probar») =====
  // Operadores + - * / ^ & % y comparaciones, referencias y rangos (también de otra hoja) y SUM, AVERAGE, MIN, MAX, COUNT,
  // COUNTA, ABS, ROUND/UP/DOWN, INT, MOD, IF, IFERROR, AND, OR, NOT, CONCAT(ENATE). Lo demás → no calculable.
  function lexFormula(src) {
    const out=[];let i=0;src=String(src||'').replace(/^=/,'');
    while(i<src.length){const rest=src.slice(i);let m;
      if((m=/^\s+/.exec(rest))){i+=m[0].length;continue;}
      if((m=/^"((?:[^"]|"")*)"/.exec(rest))){out.push({k:'str',v:m[1].replace(/""/g,'"')});i+=m[0].length;continue;}
      if((m=/^((?:'(?:[^']|'')+'|[A-Za-z_\u00C0-\uFFFF][\w.\u00C0-\uFFFF]*)!)?(\$?[A-Za-z]{1,3}\$?\d+)(?::(\$?[A-Za-z]{1,3}\$?\d+))?(?![\w(!])/.exec(rest))){out.push({k:'ref',sheet:m[1]?m[1].slice(0,-1).replace(/^'([\s\S]*)'$/,'$1').replace(/''/g,"'"):null,a:m[2].toUpperCase(),b:m[3]?m[3].toUpperCase():null});i+=m[0].length;continue;}
      if((m=/^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/.exec(rest))){out.push({k:'num',v:+m[0]});i+=m[0].length;continue;}
      if((m=/^([A-Za-z_][\w.]*)\s*\(/.exec(rest))){out.push({k:'fn',v:m[1].toUpperCase().replace(/^_XLFN\./,'')});i+=m[0].length;continue;}
      if((m=/^(TRUE|FALSE)\b/i.exec(rest))){out.push({k:'lit',v:/^t/i.test(m[1])});i+=m[0].length;continue;}
      if((m=/^(<>|<=|>=|[-+*\/^&=<>(),;%])/.exec(rest))){out.push({k:'op',v:m[1]===';'?',':m[1]});i+=m[0].length;continue;}
      throw new Error('#NAME?');
    }
    return out;
  }
  function parseFormula(toks) {
    let p=0;const peek=()=>toks[p],isOp=v=>!!toks[p]&&toks[p].k==='op'&&toks[p].v===v;
    const prec={'=':1,'<>':1,'<':1,'>':1,'<=':1,'>=':1,'&':2,'+':3,'-':3,'*':4,'/':4,'^':5};
    function primary(){const t=toks[p++];if(!t)throw new Error('#VALUE!');
      if(t.k==='num'||t.k==='str'||t.k==='lit')return {k:'lit',v:t.v};
      if(t.k==='ref')return t;
      if(t.k==='fn'){const args=[];if(!isOp(')')){for(;;){args.push(isOp(',')||isOp(')')?{k:'lit',v:null}:expr(1));if(isOp(',')){p++;continue;}break;}}if(!isOp(')'))throw new Error('#VALUE!');p++;return {k:'call',fn:t.v,args};}
      if(t.k==='op'&&t.v==='('){const e=expr(1);if(!isOp(')'))throw new Error('#VALUE!');p++;return e;}
      if(t.k==='op'&&(t.v==='-'||t.v==='+')){const e=postfix();return t.v==='-'?{k:'neg',e}:e;}
      throw new Error('#VALUE!');}
    function postfix(){let e=primary();while(isOp('%')){p++;e={k:'pct',e};}return e;}
    function expr(min){let left=postfix();for(;;){const t=peek();if(!t||t.k!=='op'||!(t.v in prec)||prec[t.v]<min)break;p++;left={k:'bin',op:t.v,a:left,b:expr(prec[t.v]+1)};}return left;}
    const e=expr(1);if(p<toks.length)throw new Error('#VALUE!');return e;
  }
  function evaluator(parsed) {
    const memo=new Map(),busy=new Set(),asts=new Map();
    const sheetBy=name=>(parsed.sheets||[]).find(s=>sameSheet(s.name,name));
    function cellVal(sh,r,c){
      const key=sh.name+'!'+r+','+c;if(memo.has(key))return memo.get(key);const cell=sh.rows[r-1]&&sh.rows[r-1][c-1];
      if(!cell)return null;let v;
      if(cell.f){if(busy.has(key))throw new Error('#CIRC');busy.add(key);try{let ast=asts.get(cell.f);if(!ast){ast=parseFormula(lexFormula(cell.f));asts.set(cell.f,ast);}v=ev(ast,sh);if(Array.isArray(v))v=v[0]??null;}finally{busy.delete(key);}}
      else{v=cell.t==='d'?(cell.n!=null?cell.n:excelSerial(cell.v)):cell.v;if(v==='')v=null;}
      memo.set(key,v);return v;
    }
    const num=v=>{if(v==null||v==='')return 0;if(typeof v==='boolean')return v?1:0;if(typeof v==='number')return v;const n=Number(String(v).trim());if(String(v).trim()===''||!Number.isFinite(n))throw new Error('#VALUE!');return n;};
    const str=v=>v==null?'':typeof v==='boolean'?(v?'TRUE':'FALSE'):typeof v==='number'?generalNum(v,'.'):String(v);
    const scalar=v=>Array.isArray(v)?(v.length===1?v[0]:(()=>{throw new Error('#VALUE!');})()):v;
    const cmp=(a,b)=>{if(typeof a==='string'||typeof b==='string'){const x=str(a).toLowerCase(),y=str(b).toLowerCase();return x<y?-1:x>y?1:0;}const x=num(a),y=num(b);return x<y?-1:x>y?1:0;};
    const truthy=v=>typeof v==='string'?(/^true$/i.test(v)?true:/^false$/i.test(v)?false:(()=>{throw new Error('#VALUE!');})()):!!num(v);
    function nums(args,sh,countText){const out=[];for(const a of args){const v=ev(a,sh);if(Array.isArray(v)){for(const x of v)if(typeof x==='number')out.push(x);else if(countText&&x!=null&&x!=='')out.push(x);}else if(countText){if(v!=null&&v!=='')out.push(v);}else if(v!=null)out.push(num(v));}return out;}
    function call(fn,args,sh){
      const a=i=>scalar(ev(args[i],sh)),rnd=(x,n,mode)=>{const f=Math.pow(10,n),y=Math.abs(x)*f*(1+Number.EPSILON);return Math.sign(x)*(mode==='up'?Math.ceil(y):mode==='down'?Math.floor(y):Math.round(y))/f;};
      switch(fn){
        case 'SUM':return nums(args,sh).reduce((s,x)=>s+x,0);
        case 'AVERAGE':{const x=nums(args,sh);if(!x.length)throw new Error('#DIV/0!');return x.reduce((s,y)=>s+y,0)/x.length;}
        case 'MIN':{const x=nums(args,sh);return x.length?Math.min(...x):0;}
        case 'MAX':{const x=nums(args,sh);return x.length?Math.max(...x):0;}
        case 'COUNT':return nums(args,sh).length;
        case 'COUNTA':return nums(args,sh,true).length;
        case 'ABS':return Math.abs(num(a(0)));
        case 'INT':return Math.floor(num(a(0)));
        case 'MOD':{const d=num(a(1));if(!d)throw new Error('#DIV/0!');const x=num(a(0));return x-d*Math.floor(x/d);}
        case 'ROUND':return rnd(num(a(0)),args[1]?num(a(1)):0);
        case 'ROUNDUP':return rnd(num(a(0)),args[1]?num(a(1)):0,'up');
        case 'ROUNDDOWN':return rnd(num(a(0)),args[1]?num(a(1)):0,'down');
        case 'IF':return truthy(a(0))?(args[1]?a(1):true):(args[2]?a(2):false);
        case 'IFERROR':try{return a(0);}catch(_){return args[1]?a(1):'';}
        case 'AND':return args.every((_,i)=>truthy(a(i)));
        case 'OR':return args.some((_,i)=>truthy(a(i)));
        case 'NOT':return !truthy(a(0));
        case 'CONCAT':case 'CONCATENATE':return args.map((_,i)=>{const v=ev(args[i],sh);return Array.isArray(v)?v.map(str).join(''):str(v);}).join('');
      }
      throw new Error('#NAME?');
    }
    function ev(n,sh){
      switch(n.k){
        case 'lit':return n.v;
        case 'ref':{const s=n.sheet?sheetBy(n.sheet):sh;if(!s)throw new Error('#REF!');const a=cellParts(n.a);if(!n.b)return cellVal(s,a.r,a.c);const b=cellParts(n.b),out=[];if((Math.abs(b.r-a.r)+1)*(Math.abs(b.c-a.c)+1)>100000)throw new Error('#VALUE!');for(let r=Math.min(a.r,b.r);r<=Math.max(a.r,b.r);r++)for(let c=Math.min(a.c,b.c);c<=Math.max(a.c,b.c);c++)out.push(cellVal(s,r,c));return out;}
        case 'neg':return -num(scalar(ev(n.e,sh)));
        case 'pct':return num(scalar(ev(n.e,sh)))/100;
        case 'call':return call(n.fn,n.args,sh);
        case 'bin':{const x=scalar(ev(n.a,sh)),y=scalar(ev(n.b,sh));switch(n.op){
          case '+':return num(x)+num(y);case '-':return num(x)-num(y);case '*':return num(x)*num(y);
          case '/':{const d=num(y);if(!d)throw new Error('#DIV/0!');return num(x)/d;}
          case '^':return Math.pow(num(x),num(y));case '&':return str(x)+str(y);
          case '=':return cmp(x,y)===0;case '<>':return cmp(x,y)!==0;case '<':return cmp(x,y)<0;case '>':return cmp(x,y)>0;case '<=':return cmp(x,y)<=0;case '>=':return cmp(x,y)>=0;}}
      }
      throw new Error('#VALUE!');
    }
    return {value(sh,r,c){try{return {ok:true,v:cellVal(sh,r,c)};}catch(e){return {ok:false,err:String(e&&e.message||e)};}}};
  }
  // Valor de una celda con fórmulas calculadas (para pruebas y para quien lo necesite).
  function evaluate(parsed,sheet,ref) { const sh=(parsed.sheets||[]).find(s=>s.name===sheet)||parsed.sheets[0],p=cellParts(ref);if(!sh||!p)return {ok:false};return evaluator(parsed).value(sh,p.r,p.c); }

  // ===== VISTA CON FORMATO =====
  const rangeParts=ref=>{const [a,b]=String(ref||'').replace(/\$/g,'').split(':'),p=cellParts(a),q=cellParts(b||a);return p&&q?{r1:Math.min(p.r,q.r),c1:Math.min(p.c,q.c),r2:Math.max(p.r,q.r),c2:Math.max(p.c,q.c)}:null;};
  const BORDER_CSS={thin:'1px solid',hair:'1px solid',dotted:'1px dotted',dashed:'1px dashed',dashDot:'1px dashed',dashDotDot:'1px dashed',medium:'2px solid',mediumDashed:'2px dashed',mediumDashDot:'2px dashed',mediumDashDotDot:'2px dashed',slantDashDot:'2px dashed',thick:'3px solid',double:'3px double'};
  const bcss=b=>b?(BORDER_CSS[b.style]||'1px solid')+' '+(b.color||'#000'):'';
  const LIMIT_R=300,LIMIT_C=60;
  const alpha=(hex,a)=>{const m=/^#?([0-9a-f]{6})$/i.exec(hex||'');if(!m)return hex;const n=parseInt(m[1],16);return `rgba(${n>>16},${(n>>8)&255},${n&255},${a})`;};
  // HTML de una hoja. opts: lang, evaluate, overlays [{sheet,r1,c1,r2,c2,color,label,kind,title}], selected {sheet,cell}, maxRows, maxCols.
  function sheetHtml(parsed,sh,opts) {
    opts=opts||{};const styles=parsed.styles||null,lang=opts.lang==='en'?'en':'es',ev=opts.evaluate?evaluator(parsed):null,csv=parsed.kind==='csv';
    const ovs=(opts.overlays||[]).filter(o=>!o.sheet||o.sheet===sh.name||(csv&&o.sheet==='csv'));
    const needR=Math.max(sh.maxR||0,...ovs.map(o=>o.r2||o.r1||0)),needC=Math.max(sh.maxC||0,...ovs.map(o=>o.c2||o.c1||0));
    const maxR=Math.min(Math.max(needR,1),opts.maxRows||LIMIT_R),maxC=Math.min(Math.max(needC,1),opts.maxCols||LIMIT_C);
    const truncated=needR>maxR||needC>maxC;
    const colPx=c=>{const x=(sh.cols||[]).find(k=>c>=k.min&&c<=k.max);if(x&&x.hidden)return 0;if(x&&x.width)return Math.max(8,Math.round(x.width*7));
      if(csv){let w=0;for(let r=0;r<Math.min(sh.rows.length,200);r++){const v=sh.rows[r]&&sh.rows[r][c-1];if(v)w=Math.max(w,String(v.v).length);}return Math.min(320,Math.max(64,w*7+12));}
      return sh.defColW?Math.round(sh.defColW*7):Math.round(((sh.baseColW!=null?+sh.baseColW:8)+0.43)*7+5);};
    const rowPx=r=>{const x=sh.rowInfo&&sh.rowInfo[r];if(x&&x.hidden)return 0;if(x&&x.ht)return Math.round(x.ht*4/3);return Math.round((sh.defRowH||15)*4/3);};
    const widths=[];for(let c=1;c<=maxC;c++)widths[c]=colPx(c);
    // merges: maestra → spans visibles; resto, cubiertas
    const master={},covered=new Set();
    for(const m of sh.merges||[]){const g=rangeParts(m);if(!g||g.r1>maxR||g.c1>maxC)continue;let rs=0,cs=0;for(let r=g.r1;r<=Math.min(g.r2,maxR);r++)if(rowPx(r))rs++;for(let c=g.c1;c<=Math.min(g.c2,maxC);c++)if(widths[c])cs++;master[g.r1+','+g.c1]={rs:Math.max(1,rs),cs:Math.max(1,cs),g};for(let r=g.r1,R2=Math.min(g.r2,maxR);r<=R2;r++)for(let c=g.c1,C2=Math.min(g.c2,maxC);c<=C2;c++)if(r!==g.r1||c!==g.c1)covered.add(r+','+c);}
    // estilos por índice → clase CSS
    const cls={},css=[],xfOf=s=>styles&&styles.xfs[+s||0];
    const fontCss=f=>f?`${f.b?'font-weight:700;':''}${f.i?'font-style:italic;':''}${f.u||f.strike?`text-decoration:${f.u?'underline':''} ${f.strike?'line-through':''};`:''}font-size:${Math.round(f.sz*4/3*10)/10}px;${f.color?`color:${f.color};`:''}${f.name?`font-family:"${f.name.replace(/["\\<>]/g,'')}",Calibri,Arial,sans-serif;`:''}`:'';
    function styleClass(s){s=+s||0;if(cls[s]!=null)return cls[s];const xf=xfOf(s);if(!xf){cls[s]='';return '';}
      const font=styles.fonts[xf.fontId],fill=styles.fills[xf.fillId],name='sx-k'+s;let rule=fontCss(font);
      if(fill&&fill.bg)rule+=`background-color:${fill.bg};border-right-color:${fill.bg};border-bottom-color:${fill.bg};`;
      if(xf.h&&xf.h!=='general')rule+=`text-align:${xf.h==='centerContinuous'||xf.h==='center'?'center':xf.h==='right'?'right':xf.h==='justify'||xf.h==='distributed'?'justify':'left'};`;
      if(xf.v)rule+=`vertical-align:${xf.v==='center'||xf.v==='distributed'?'middle':xf.v==='top'?'top':'bottom'};`;
      if(xf.wrap)rule+='white-space:pre-wrap;word-break:break-word;';
      if(xf.indent)rule+=`padding-left:${3+xf.indent*9}px;`;
      css.push(`.sx-k${s}{${rule}}`);cls[s]=name;return name;}
    const borderOf=s=>{const xf=xfOf(s);return xf&&styles.borders[xf.borderId]||{};};
    const cellAt=(r,c)=>sh.rows[r-1]&&sh.rows[r-1][c-1];
    // overlays por celda
    const ovAt=new Map();
    ovs.forEach((o,i)=>{const r2=o.r2||o.r1,c2=o.c2||o.c1;for(let r=o.r1;r<=Math.min(r2,maxR);r++)for(let c=o.c1;c<=Math.min(c2,maxC);c++){const k=r+','+c;if(!ovAt.has(k))ovAt.set(k,[]);ovAt.get(k).push({o,i,top:r===o.r1,bottom:r===r2,left:c===o.c1,right:c===c2,first:r===o.r1&&c===o.c1});}});
    const sel=opts.selected&&(!opts.selected.sheet||opts.selected.sheet===sh.name)?cellParts(opts.selected.cell):null;
    const visCols=[];for(let c=1;c<=maxC;c++)if(widths[c])visCols.push(c);
    const total=visCols.reduce((s,c)=>s+widths[c],0)+40;
    let html=`<table class="sx-grid${sh.grid===false?' sx-nogrid':''}" style="width:${total}px"><colgroup><col style="width:40px">${visCols.map(c=>`<col style="width:${widths[c]}px">`).join('')}</colgroup><thead><tr><th class="sx-corner"></th>${visCols.map(c=>`<th class="sx-ch${sel&&sel.c===c?' sx-hon':''}">${colName(c)}</th>`).join('')}</tr></thead><tbody>`;
    let stale=0,uncalc=0,ev0=null;
    for(let r=1;r<=maxR;r++){const h=rowPx(r);if(!h)continue;
      html+=`<tr style="height:${h}px"><th class="sx-rh${sel&&sel.r===r?' sx-hon':''}">${r}</th>`;
      for(const c of visCols){const key=r+','+c;if(covered.has(key))continue;
        const cell=cellAt(r,c),mg=master[key],s=cell?cell.s:(sh.cols||[]).find(k=>c>=k.min&&c<=k.max)?.s,klass=[styleClass(s)];let style='',inner='',title='';
        // valor visible
        if(cell&&cell.v!==undefined){let res;
          const cached=cell.v!==''&&cell.v!=null;
          if(cell.f&&(ev||!cached)){const x=(ev||(ev0=ev0||evaluator(parsed))).value(sh,r,c);if(x.ok)res=cellText(cell,styles,lang,x.v===null?'':(cell.t==='d'&&typeof x.v==='string'?excelSerial(x.v):x.v));else if(cached){res=cellText(cell,styles,lang);klass.push('sx-stale');stale++;title=t('Valor guardado en el archivo (puede no estar actualizado): =','Value stored in the file (may be out of date): =')+cell.f;}else{res={text:'='+cell.f};klass.push('sx-formula');uncalc++;}}
          else res=cellText(cell,styles,lang);
          inner=enc(res.text);if(res.color)style+=`color:${res.color};`;
          const xf=xfOf(s),isNum=cell.t==='n'||cell.t==='d'||(typeof cell.v==='number')||(csv&&PURE_NUM.test(String(cell.v).trim().replace(',','.')))||(cell.f&&/^-?[\d.,]+%?$/.test(res.text||''));
          if(!xf||!xf.h||xf.h==='general'){if(cell.t==='b'||cell.t==='e')klass.push('sx-c');else if(isNum)klass.push('sx-r');}
          if(cell.f&&!title)title='='+cell.f;
          // texto que desborda a la derecha si la vecina está vacía
          if(!isNum&&inner&&!(xf&&xf.wrap)&&!mg){const nb=cellAt(r,c+1);if((!nb||nb.v===''||nb.v==null)&&!covered.has(r+','+(c+1)))klass.push('sx-ov');}
        }
        // bordes: derecho/inferior propios o el izquierdo/superior de la vecina
        if(styles){const span=mg?mg.g:{r2:r,c2:c};const own=borderOf(s),rightN=cellAt(r,span.c2+1),downN=cellAt(span.r2+1,c);const R=own.r||(rightN&&borderOf(rightN.s).l),B=own.b||(downN&&borderOf(downN.s).t);if(R)style+=`border-right:${bcss(R)};`;if(B)style+=`border-bottom:${bcss(B)};`;if(c===visCols[0]&&own.l)style+=`box-shadow:inset 1px 0 0 ${own.l.color||'#000'};`;}
        // overlays
        const ol=ovAt.get(key);
        if(ol){const sh2=[],bg=[];let tag='';for(const x of ol){const col=x.o.color||'#0f6cbd',w=x.o.kind==='field'?2:2;if(x.top)sh2.push(`inset 0 ${w}px 0 ${col}`);if(x.bottom)sh2.push(`inset 0 -${w}px 0 ${col}`);if(x.left)sh2.push(`inset ${w}px 0 0 ${col}`);if(x.right)sh2.push(`inset -${w}px 0 0 ${col}`);bg.push(alpha(col,x.o.kind==='header'?.22:x.o.kind==='rows'?.07:x.o.kind==='total'?.16:.14));if(x.first&&x.o.label)tag+=`<span class="sx-tag" style="background:${col}">${enc(x.o.label)}</span>`;if(x.o.title)title=(title?title+'\n':'')+x.o.title;}
          style+=`box-shadow:${sh2.join(',')||'none'};background-image:${bg.map(b=>`linear-gradient(${b},${b})`).join(',')};`;if(tag){inner=tag+inner;klass.push('sx-has-tag');}klass.push('sx-ovl');}
        if(sel&&sel.r===r&&sel.c===c)klass.push('sx-sel');
        const k=klass.filter(Boolean).join(' ');
        html+=`<td data-r="${r}" data-c="${c}"${k?` class="${k}"`:''}${mg?` rowspan="${mg.rs}" colspan="${mg.cs}"`:''}${style?` style="${style}"`:''}${title?` title="${enc(title)}"`:''}>${inner}</td>`;
      }
      html+='</tr>';
    }
    html+='</tbody></table>';
    const f0=styles&&styles.fonts[0];
    return {html,css:css.join('')+(f0?`.sx-grid{${fontCss(f0)}}`:''),truncated,maxR,maxC,stale,uncalc};
  }
  // Word: párrafos (títulos, negrita, cursiva, tamaños, colores, alineación) y tablas.
  function docxBlocks(xml) {
    const runs=p=>[...p.matchAll(/<w:r\b[^>]*>([\s\S]*?)<\/w:r>/g)].map(m=>{const rp=(m[1].match(/<w:rPr\b[^>]*>([\s\S]*?)<\/w:rPr>/)||[])[1]||'',flag=tag=>{const x=rp.match(new RegExp(`<w:${tag}\\b([^>]*?)\\/?>`));return !!x&&!/w:val="(?:0|false|none)"/.test(x[1]);};
      const sz=(rp.match(/<w:sz\b[^>]*w:val="(\d+)"/)||[])[1],col=(rp.match(/<w:color\b[^>]*w:val="([0-9A-Fa-f]{6})"/)||[])[1];
      const text=[...m[1].matchAll(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>|<w:(tab|br|cr)\b[^>]*\/>/g)].map(x=>x[1]!=null?dec(x[1]):x[2]==='tab'?'\t':'\n').join('');
      return {t:text,b:flag('b'),i:flag('i'),u:flag('u'),sz:sz?+sz/2:0,color:col?'#'+col:''};}).filter(r=>r.t);
    const para=p=>{const pp=(p.match(/<w:pPr\b[^>]*>([\s\S]*?)<\/w:pPr>/)||[])[1]||'',st=(pp.match(/<w:pStyle\b[^>]*w:val="([^"]*)"/)||[])[1]||'',jc=(pp.match(/<w:jc\b[^>]*w:val="([^"]*)"/)||[])[1]||'';const hm=st.match(/^(?:heading|t[ií]?tulo|ttulo)\s*(\d)/i);return {k:'p',runs:runs(p),h:hm?+hm[1]:/^(title|t[ií]?tulo|ttulo)$/i.test(st)?1:0,align:({both:'justify',distribute:'justify',justify:'justify',end:'right',right:'right',start:'left',left:'left',center:'center'})[jc]||'',list:/<w:numPr\b/.test(pp)};};
    const body=(xml.match(/<w:body\b[^>]*>([\s\S]*)<\/w:body>/)||[])[1]||xml,out=[];
    for(const m of body.matchAll(/<w:tbl\b[^>]*>[\s\S]*?<\/w:tbl>|<w:p\b[^>]*?(?:\/>|>[\s\S]*?<\/w:p>)/g)){
      if(m[0].startsWith('<w:tbl')){out.push({k:'table',rows:[...m[0].matchAll(/<w:tr\b[^>]*>([\s\S]*?)<\/w:tr>/g)].map(tr=>[...tr[1].matchAll(/<w:tc\b[^>]*>([\s\S]*?)<\/w:tc>/g)].map(tc=>({span:+((tc[1].match(/<w:gridSpan\b[^>]*w:val="(\d+)"/)||[])[1]||1),fill:((tc[1].match(/<w:shd\b[^>]*w:fill="([0-9A-Fa-f]{6})"/)||[])[1]||''),paras:[...tc[1].matchAll(/<w:p\b[^>]*?(?:\/>|>[\s\S]*?<\/w:p>)/g)].map(x=>para(x[0]))})))});}
      else out.push(para(m[0]));
    }
    return out;
  }
  function docHtml(parsed,opts) {
    opts=opts||{};const blocks=parsed.blocks||[];
    const runsHtml=rs=>rs.map(r=>{let st='';if(r.b)st+='font-weight:700;';if(r.i)st+='font-style:italic;';if(r.u)st+='text-decoration:underline;';if(r.sz>0&&r.sz<200)st+=`font-size:${Math.round(r.sz*4/3)}px;`;if(/^#[0-9A-Fa-f]{6}$/.test(r.color||'')&&r.color!=='#000000')st+=`color:${r.color};`;const x=enc(r.t).replace(/\n/g,'<br>').replace(/\t/g,'&emsp;');return st?`<span style="${st}">${x}</span>`:x;}).join('');
    const pHtml=p=>{const tag=p.h?'h'+Math.min(4,p.h+1):'p',al=/^(center|right|justify)$/.test(p.align||'')?p.align:'',st=al?` style="text-align:${al}"`:'';return `<${tag}${st}${p.list?' class="sx-li"':''}>${runsHtml(p.runs)||'&nbsp;'}</${tag}>`;};
    let html='';
    if(!blocks.length)html=(parsed.paras||[]).map(x=>`<p>${enc(x)}</p>`).join('');
    else for(const b of blocks)html+=b.k==='table'?`<table class="sx-wtable">${b.rows.map(r=>`<tr>${r.map(c=>`<td${c.span>1?` colspan="${Math.min(64,c.span|0)}"`:''}${/^[0-9A-Fa-f]{6}$/.test(c.fill||'')?` style="background:#${c.fill}"`:''}>${c.paras.map(pHtml).join('')}</td>`).join('')}</tr>`).join('')}</table>`:pHtml(b);
    return `<div class="sx-page">${html}</div>`;
  }
  // pdf.js (Apache 2.0) desde cdnjs con versión fija; el worker se carga como blob (mismo origen) para Apps Script.
  const PDFJS_BASE='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
  let pdfjsP=null;
  function loadPdfJs() {
    if(W.pdfjsLib)return Promise.resolve(W.pdfjsLib);if(!W.document)return Promise.reject(new Error('pdf.js'));
    return pdfjsP||(pdfjsP=new Promise((ok,no)=>{const s=W.document.createElement('script');s.src=PDFJS_BASE+'pdf.min.js';s.crossOrigin='anonymous';
      s.onload=async()=>{const lib=W.pdfjsLib;if(!lib){pdfjsP=null;no(new Error('pdf.js'));return;}try{const txt=await (await fetch(PDFJS_BASE+'pdf.worker.min.js')).text();lib.GlobalWorkerOptions.workerSrc=URL.createObjectURL(new Blob([txt],{type:'text/javascript'}));}catch(_){lib.GlobalWorkerOptions.workerSrc=PDFJS_BASE+'pdf.worker.min.js';}ok(lib);};
      s.onerror=()=>{pdfjsP=null;s.remove();no(new Error('pdf.js'));};(W.document.head||W.document.documentElement).appendChild(s);}));
  }
  // Pinta las páginas del PDF en box (máx. 30); si pdf.js no carga, muestra el texto extraído.
  async function pdfInto(box,bytes,text,opts) {
    opts=opts||{};const zoom=opts.zoom||1,maxPages=opts.maxPages||30;
    try{
      const lib=await loadPdfJs(),pdf=await lib.getDocument({data:bytes.slice()}).promise,n=Math.min(pdf.numPages,maxPages);box.innerHTML='';
      const width=Math.max(320,Math.min(900,(box.clientWidth||800)-24));
      for(let i=1;i<=n;i++){const page=await pdf.getPage(i),vp0=page.getViewport({scale:1}),scale=width/vp0.width*zoom,ratio=W.devicePixelRatio||1,vp=page.getViewport({scale:scale*ratio}),c=W.document.createElement('canvas');c.width=vp.width;c.height=vp.height;c.style.width=Math.round(vp.width/ratio)+'px';c.style.height=Math.round(vp.height/ratio)+'px';c.className='sx-pdfpage';box.appendChild(c);await page.render({canvasContext:c.getContext('2d'),viewport:vp}).promise;}
      if(pdf.numPages>n){const d=W.document.createElement('div');d.className='sx-note';d.textContent=t(`Se muestran ${n} de ${pdf.numPages} páginas.`,`Showing ${n} of ${pdf.numPages} pages.`);box.appendChild(d);}
      return true;
    }catch(e){box.innerHTML=`<div class="sx-note">${enc(t('No se pudo cargar el visor de PDF (pdf.js); se muestra el texto extraído.','The PDF viewer (pdf.js) could not be loaded; showing the extracted text.'))}</div><pre class="sx-pdftext">${enc(text||'')}</pre>`;return false;}
  }
  let renderCss=false,renderSeq=0;
  function ensureRenderCss() {
    if(renderCss||!W.document)return;renderCss=true;const st=W.document.createElement('style');st.id='sx-render-css';
    st.textContent='.sx-root{display:flex;flex-direction:column;min-height:0;border:1px solid var(--line,#d4d8dc);border-radius:4px;background:var(--panel,#fff);overflow:hidden}'
      +'.sx-bar{display:flex;align-items:center;gap:6px;padding:4px 8px;border-bottom:1px solid var(--line,#d4d8dc);font:12px system-ui,sans-serif;color:var(--muted,#616161);flex-wrap:wrap}.sx-bar button{font:inherit;padding:2px 8px;border:1px solid var(--line2,#c7c7c7);border-radius:4px;background:var(--panel,#fff);color:var(--ink,#242424);cursor:pointer}.sx-bar .sx-sp{flex:1}.sx-bar .sx-warn{color:var(--warn,#bc4b09)}'
      +'.sx-scroll{overflow:auto;max-height:var(--sx-h,65vh);background:#fff;position:relative}.sx-zoom{display:inline-block;transform-origin:0 0}'
      +'.sx-grid{border-collapse:separate;border-spacing:0;table-layout:fixed;background:#fff;color:#000;font:14.7px Calibri,Carlito,Arial,sans-serif}'
      +'.sx-root .sx-grid td{background-color:#fff;color:#000;text-align:left;border-right:1px solid #e2e2e2;border-bottom:1px solid #e2e2e2;padding:0 3px;white-space:nowrap;overflow:hidden;vertical-align:bottom;line-height:1.2;cursor:cell;background-clip:padding-box;font:inherit}'
      +'.sx-root .sx-grid.sx-nogrid td{border-right-color:transparent;border-bottom-color:transparent}'
      +'.sx-root .sx-grid th{position:sticky;background:#f3f3f3;color:#666;font:11px system-ui,sans-serif;font-weight:400;border-right:1px solid #d6d6d6;border-bottom:1px solid #d6d6d6;padding:0;text-align:center;z-index:2}.sx-grid thead th{top:0;height:20px}.sx-grid th.sx-rh{left:0;z-index:1}.sx-grid th.sx-corner{left:0;top:0;z-index:3}.sx-grid th.sx-hon{background:#dfe9f5;color:#0f6cbd;font-weight:600}'
      +'.sx-root .sx-grid td.sx-r{text-align:right}.sx-root .sx-grid td.sx-c{text-align:center}.sx-root .sx-grid td.sx-ov{overflow:visible}.sx-root .sx-grid td.sx-sel{outline:2px solid #107c41;outline-offset:-2px}'
      +'.sx-root .sx-grid td.sx-stale{color:#555!important;font-style:italic}.sx-root .sx-grid td.sx-formula{color:#8a8a8a!important;font:italic 12px ui-monospace,Menlo,Consolas,monospace}'
      +'.sx-root .sx-grid td.sx-has-tag{position:relative;overflow:visible}.sx-tag{position:absolute;left:-1px;top:0;transform:translateY(-100%);color:#fff;font:600 10px/14px system-ui,sans-serif;padding:0 5px;border-radius:3px 3px 3px 0;white-space:nowrap;z-index:1;pointer-events:none;max-width:220px;overflow:hidden;text-overflow:ellipsis}'
      +'.sx-notags .sx-tag{display:none}.sx-tag{opacity:.88}.sx-tag:hover{opacity:1}'+'.sx-tabs{display:flex;gap:0;border-top:1px solid var(--line,#d4d8dc);background:var(--head,#fafafa);overflow-x:auto}.sx-tabs button{font:12px system-ui,sans-serif;border:0;border-right:1px solid var(--line,#d4d8dc);background:transparent;color:var(--muted,#616161);padding:5px 14px;cursor:pointer;white-space:nowrap}.sx-tabs button.on{background:#fff;color:#107c41;font-weight:600;box-shadow:inset 0 -2px 0 #107c41}.sx-tabs button.hid{font-style:italic;opacity:.7}'
      +'.sx-page{background:#fff;color:#000;max-width:794px;margin:16px auto;padding:56px 64px;box-shadow:0 1px 4px rgba(0,0,0,.2);font:14.7px Calibri,Carlito,Arial,sans-serif;line-height:1.35}.sx-page p{margin:0 0 8px}.sx-page h2{font-size:21px;margin:12px 0 8px}.sx-page h3{font-size:18px;margin:10px 0 6px}.sx-page h4{font-size:16px;margin:8px 0 6px}.sx-page .sx-li{padding-left:20px;position:relative}.sx-page .sx-li:before{content:"•";position:absolute;left:6px}.sx-wtable{border-collapse:collapse;width:100%;margin:6px 0 12px}.sx-root .sx-wtable td{border:1px solid #999;padding:3px 6px;vertical-align:top;background:#fff;color:#000;white-space:normal}.sx-wtable td p{margin:0}'
      +'.sx-docwrap{background:#e9e9e9;padding:4px 0;overflow:auto;max-height:var(--sx-h,65vh)}.sx-pdf{background:#e9e9e9;padding:12px;display:flex;flex-direction:column;align-items:center;gap:12px;overflow:auto;max-height:var(--sx-h,65vh)}.sx-pdfpage{background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.25)}.sx-pdftext{white-space:pre-wrap;background:#fff;color:#000;padding:16px;margin:0;font:13px ui-monospace,Menlo,monospace;width:100%;box-sizing:border-box}.sx-note{font:12px system-ui,sans-serif;color:#5c5c5c;padding:6px}';
    (W.document.head||W.document.documentElement).appendChild(st);
  }
  // Vista del archivo como se ve terminado. Devuelve un elemento; .update(opts) lo repinta (mismas opciones), .sheet() da la hoja actual.
  // opts: sheet, overlays, selected, evaluate, lang, zoom, height (CSS), onCell({sheet,cell,r,c,el,event,value}), onSheet(name)
  function render(parsed,opts) {
    if(!W.document)throw new Error('render necesita un documento');ensureRenderCss();opts=Object.assign({},opts||{});
    const doc=W.document,root=doc.createElement('div'),uid='v'+(++renderSeq);root.className='sx-root';root.dataset.sx=uid;if(opts.height)root.style.setProperty('--sx-h',opts.height);
    let zoom=opts.zoom||1,current=opts.sheet||'',styleEl=null;
    const sheets=parsed&&parsed.sheets||[],lang=()=>opts.lang||((doc.documentElement.lang||'es').slice(0,2)==='en'?'en':'es');
    const curSheet=()=>sheets.find(s=>s.name===current)||sheets.find(s=>!s.hidden)||sheets[0];
    const zoomBar=extra=>`<div class="sx-bar"><button type="button" data-sxz="-">−</button><span>${Math.round(zoom*100)}%</span><button type="button" data-sxz="+">+</button><button type="button" data-sxz="1">100%</button>${opts.overlays&&opts.overlays.length&&parsed&&parsed.sheets&&parsed.sheets.length?`<button type="button" data-sxtag title="${enc(t('Mostrar u ocultar los nombres de los campos','Show or hide the field names'))}">${enc(root.classList.contains('sx-notags')?t('Mostrar etiquetas','Show labels'):t('Ocultar etiquetas','Hide labels'))}</button>`:''}${extra||''}<span class="sx-sp"></span>${opts.note?`<span>${enc(opts.note)}</span>`:''}</div>`;
    function paint(){
      const sc=root.querySelector('.sx-scroll,.sx-docwrap,.sx-pdf'),top=sc?sc.scrollTop:0,left=sc?sc.scrollLeft:0;
      if(!parsed){root.innerHTML='';return;}
      if(parsed.kind==='pdf'){root.innerHTML=zoomBar()+'<div class="sx-pdf"></div>';const box=root.querySelector('.sx-pdf');if(parsed.raw)pdfInto(box,parsed.raw,parsed.text,{zoom});else box.innerHTML=`<pre class="sx-pdftext">${enc(parsed.text||'')}</pre>`;return;}
      if(parsed.kind==='docx'){root.innerHTML=zoomBar()+`<div class="sx-docwrap"><div class="sx-zoom" style="zoom:${zoom};display:block">${docHtml(parsed)}</div></div>`;const s2=root.querySelector('.sx-docwrap');s2.scrollTop=top;return;}
      const sh=curSheet();if(!sh){root.innerHTML=`<div class="sx-note">${enc(t('El archivo no tiene hojas.','The file has no sheets.'))}</div>`;return;}current=sh.name;
      const out=sheetHtml(parsed,sh,Object.assign({},opts,{lang:lang()}));
      if(!styleEl){styleEl=doc.createElement('style');root.appendChild(styleEl);}
      const warn=[out.truncated?t(`Se muestran ${out.maxR} filas × ${out.maxC} columnas.`,`Showing ${out.maxR} rows × ${out.maxC} columns.`):'',out.stale?t(`${out.stale} fórmula(s) con el valor guardado.`,`${out.stale} formula(s) with the stored value.`):'',out.uncalc?t(`${out.uncalc} fórmula(s) sin calcular (en gris).`,`${out.uncalc} formula(s) not calculated (grey).`):''].filter(Boolean).join(' ');
      root.innerHTML=zoomBar(warn?`<span class="sx-warn">${enc(warn)}</span>`:'')+`<div class="sx-scroll"><div class="sx-zoom sx-base" style="zoom:${zoom}">${out.html}</div></div>`+(sheets.length>1?`<div class="sx-tabs">${sheets.map(s=>`<button type="button" data-sxs="${enc(s.name)}" class="${s.name===sh.name?'on':''}${s.hidden?' hid':''}"${s.hidden?` title="${enc(t('Hoja oculta','Hidden sheet'))}"`:''}>${enc(s.name)}</button>`).join('')}</div>`:'');
      styleEl.textContent=out.css.replace(/\.sx-/g,`.sx-root[data-sx="${uid}"] .sx-`);root.appendChild(styleEl);
      const s2=root.querySelector('.sx-scroll');s2.scrollTop=top;s2.scrollLeft=left;
    }
    root.addEventListener('click',e=>{
      if(e.target.closest('[data-sxtag]')){root.classList.toggle('sx-notags');paint();return;}const z=e.target.closest('[data-sxz]');if(z){const k=z.dataset.sxz;zoom=k==='1'?1:Math.max(.4,Math.min(2.5,Math.round((zoom+(k==='+'?.1:-.1))*10)/10));paint();return;}
      const sb=e.target.closest('[data-sxs]');if(sb){current=sb.dataset.sxs;paint();if(opts.onSheet)opts.onSheet(current);return;}
      const td=e.target.closest('td[data-r]');if(td&&opts.onCell){const sh=curSheet(),r=+td.dataset.r,c=+td.dataset.c,cell=sh.rows[r-1]&&sh.rows[r-1][c-1];opts.onCell({sheet:parsed.kind==='csv'?'csv':sh.name,cell:cellRef(c,r),r,c,el:td,event:e,value:cell?cell.v:''});}
    });
    root.update=o=>{Object.assign(opts,o||{});if(o&&o.sheet)current=o.sheet;paint();};
    root.sheet=()=>{const s=curSheet();return s?(parsed.kind==='csv'?'csv':s.name):'';};
    paint();return root;
  }
  // Diálogo de vista previa: blob/b64/buf + name, o parsed ya leído. Las fórmulas se calculan (evaluate) salvo evaluate:false.
  async function preview(opts) {
    opts=opts||{};if(!W.document)return null;ensureDialogCss();ensureRenderCss();
    let parsed=opts.parsed;
    if(!parsed){const buf=opts.buf||(opts.blob?new Uint8Array(await opts.blob.arrayBuffer()):null);parsed=await read({name:opts.name||'file.xlsx',buf,b64:opts.b64});}
    return new Promise(resolve=>{
      const back=W.document.createElement('div');back.className='si-backdrop';
      back.innerHTML=`<section class="si-panel" role="dialog" aria-modal="true" style="width:min(1200px,97vw);max-height:94vh;display:flex;flex-direction:column"><div style="display:flex;align-items:center;gap:10px;margin-bottom:10px"><h2 style="margin:0;flex:1;font-size:16px">${enc(opts.title||t('Vista previa','Preview'))}${opts.name?` <span class="si-meta">${enc(opts.name)}</span>`:''}</h2><button type="button" data-close>${enc(t('Cerrar','Close'))}</button></div><div data-view style="min-height:0;flex:1"></div></section>`;
      W.document.body.appendChild(back);
      const view=render(parsed,{evaluate:opts.evaluate!==false,lang:opts.lang,height:'calc(94vh - 120px)',overlays:opts.overlays});back.querySelector('[data-view]').appendChild(view);
      const close=()=>{W.document.removeEventListener('keydown',key);back.remove();resolve(true);},key=e=>{if(e.key==='Escape')close();};
      W.document.addEventListener('keydown',key);back.addEventListener('click',e=>{if(e.target===back||e.target.closest('[data-close]'))close();});
    });
  }
  // Overlays de una interpretación sobre el archivo leído: campos (color según confianza) y tablas (cabecera, filas, totales).
  const CONF_COLOR={high:'#107c10',medium:'#c87d0a',low:'#c50f1f'},TABLE_COLORS=['#8764b8','#038387','#c239b3','#4f6bed','#986f0b','#e3008c'];
  function overlaysOf(interp,parsed) {
    const out=[];interp=interp||{};
    (interp.fields||[]).forEach(f=>{const p=cellParts(f.cell);if(!p)return;const conf=CONF_COLOR[f.confidence]||'#0f6cbd';out.push({sheet:f.sheet||'',r1:p.r,c1:p.c,color:conf,label:f.name||f.concept||'',kind:'field',ref:{type:'field',id:f.id},title:[f.name,f.confidence?t('Confianza: ','Confidence: ')+t({high:'alta',medium:'media',low:'baja'}[f.confidence]||f.confidence,f.confidence):'',f.why||''].filter(Boolean).join(' · ')});});
    (interp.tables||[]).forEach((tb,i)=>{
      const cols=(tb.cols||[]).map(c=>colNum(String(c.col||'').toUpperCase().replace(/[^A-Z]/g,''))).filter(c=>c>0);if(!cols.length)return;
      const c1=Math.min(...cols),c2=Math.max(...cols),color=TABLE_COLORS[i%TABLE_COLORS.length],first=Math.max(1,+tb.firstRow||1),head=+tb.headerRow||0,total=+tb.totalRow||0;
      const sh=parsed&&(parsed.sheets||[]).find(s=>s.name===tb.sheet||(parsed.kind==='csv'&&s.name==='csv'));let last=first;
      if(sh){for(let r=first;r<=Math.min(sh.maxR||first,first+400);r++){if(total&&r>=total)break;const row=sh.rows[r-1]||[];if(cols.some(c=>row[c-1]&&row[c-1].v!==''&&row[c-1].v!=null))last=r;else if(r>first)break;}}
      if(total&&total>first)last=Math.max(first,total-1);
      const title=[tb.name,tb.why||''].filter(Boolean).join(' · ');
      if(head&&head<first)out.push({sheet:tb.sheet||'',r1:head,c1,r2:head,c2,color,label:tb.name||tb.concept||t('Tabla','Table'),kind:'header',ref:{type:'table',id:tb.id},title});
      out.push({sheet:tb.sheet||'',r1:first,c1,r2:last,c2,color,label:head&&head<first?'':(tb.name||''),kind:'rows',ref:{type:'table',id:tb.id},title:title+' · '+t('filas','rows')});
      if(total)out.push({sheet:tb.sheet||'',r1:total,c1,r2:total,c2,color,label:'Σ',kind:'total',ref:{type:'table',id:tb.id},title:title+' · '+t('totales','totals')});
    });
    return out;
  }
  // Etiqueta más cercana a una celda (a la izquierda en la misma fila o encima), para aprender correcciones.
  function labelFor(parsed,sheet,ref) {
    const sh=(parsed&&parsed.sheets||[]).find(s=>s.name===sheet)||(parsed&&parsed.sheets||[])[0],p=cellParts(ref);if(!sh||!p)return '';
    const txt=(r,c)=>{const x=sh.rows[r-1]&&sh.rows[r-1][c-1];return x&&typeof x.v==='string'&&x.v.trim()&&!PURE_NUM.test(x.v.trim())?x.v.trim():'';};
    for(let c=p.c-1;c>=Math.max(1,p.c-4);c--){const v=txt(p.r,c);if(v)return v.slice(0,80);}
    for(let r=p.r-1;r>=Math.max(1,p.r-3);r--){const v=txt(r,p.c);if(v)return v.slice(0,80);}
    return '';
  }
  // ===== DESCRIPCIÓN PARA LA IA =====
  // Por celda: REF=valor {marcas}; marcas: b negrita, i cursiva, bg relleno, imp importe, fecha, %, num, f:=fórmula, m:rango combinado.
  // Bloques separados por filas vacías; si pasa de maxChars se recortan las filas centrales de los bloques largos, luego las fórmulas.
  function cellMarks(cell,styles,mergeOf) {
    const m=[];if(!cell)return m;const xf=styles&&styles.xfs[+cell.s||0];
    if(xf){const font=styles.fonts[xf.fontId]||{},fill=styles.fills[xf.fillId];if(font.b)m.push('b');if(font.i)m.push('i');if(fill&&fill.bg)m.push('bg');}
    if(cell.t==='d')m.push('fecha');
    else if(typeof cell.v==='number'&&styles){const code=fmtCode(styles,cell.s);if(/%/.test(code))m.push('%');else if(/[€$£]|\[\$|0\.00|#,##0/.test(code))m.push('imp');else if(!/^general$/i.test(code))m.push('num');}
    if(mergeOf)m.push('m:'+mergeOf);
    if(cell.f)m.push('f:='+cell.f.slice(0,60));
    return m;
  }
  function describe(parsed,opts) {
    if(!parsed)return '';opts=opts||{};const max=opts.maxChars??60000,styles=parsed.styles||null,en=opts.lang==='en';
    const parts=[];
    if(parsed.kind==='docx'&&parsed.blocks&&parsed.blocks.length){
      const ln=[];for(const b of parsed.blocks){if(b.k==='table')ln.push(...b.rows.map(r=>'| '+r.map(c=>c.paras.map(p=>p.runs.map(x=>x.t).join('')).join(' ')).join(' | ')+' |'));else{const s=b.runs.map(x=>x.t).join('');if(s.trim())ln.push((b.h?'#'.repeat(Math.min(3,b.h))+' ':'')+(b.runs.length&&b.runs.every(x=>x.b)?'**'+s+'**':s));}}
      parts.push({head:'',blocks:[ln]});
    }else if(parsed.text)parts.push({head:'',blocks:[parsed.text.split('\n')]});
    for(const sh of parsed.sheets||[]){
      const mergeAt={};for(const m of sh.merges||[]){const g=rangeParts(m);if(g)mergeAt[g.r1+','+g.c1]=m;}
      let minR=0,maxR=0,minC=0,maxC=0;const rowsTxt=[];
      for(let r=0;r<sh.rows.length;r++){const row=sh.rows[r];if(!row)continue;const cells=[];
        for(let c=0;c<row.length;c++){const x=row[c];if(!x||((x.v===undefined||x.v===''||x.v===null)&&!x.f))continue;let v=typeof x.v==='string'?x.v.replace(/\s+/g,' ').trim():(x.v??'');if(typeof v==='string'&&v.length>80)v=v.slice(0,80)+'…';if(v===''&&!x.f)continue;
          const mk=cellMarks(x,styles,mergeAt[(r+1)+','+(c+1)]);cells.push({c:c+1,s:cellRef(c+1,r+1)+'='+v+(mk.length?' {'+mk.join(',')+'}':''),plain:cellRef(c+1,r+1)+'='+v+(mk.filter(k=>!k.startsWith('f:')).length?' {'+mk.filter(k=>!k.startsWith('f:')).join(',')+'}':'')});
          minC=minC?Math.min(minC,c+1):c+1;maxC=Math.max(maxC,c+1);}
        if(cells.length){rowsTxt.push({r:r+1,full:cells.map(x=>x.s).join(' | '),plain:cells.map(x=>x.plain).join(' | ')});if(!minR)minR=r+1;maxR=r+1;}
      }
      const blocks=[];let cur=null;for(const x of rowsTxt){if(!cur||x.r>cur.to+1){cur={from:x.r,to:x.r,rows:[]};blocks.push(cur);}cur.to=x.r;cur.rows.push(x);}
      const head=`## ${en?'Sheet':'Hoja'} «${sh.name}»${sh.hidden?(en?' (hidden)':' (oculta)'):''}${maxR?` ${en?'used':'usado'} ${cellRef(minC,minR)}:${cellRef(maxC,maxR)}`:(en?' (empty)':' (vacía)')}`;
      parts.push({head,sheet:true,blocks,merges:(sh.merges||[]).length?'merges: '+sh.merges.slice(0,80).join(', '):''});
    }
    const build=(level)=>{const out=[];
      for(const p of parts){if(p.head)out.push(p.head);
        if(!p.sheet){out.push(...p.blocks[0]);continue;}
        for(const b of p.blocks){out.push(`-- ${en?'rows':'filas'} ${b.from}-${b.to} --`);const keepH=level===0?Infinity:level===1?12:level===2?6:3,keepT=level===0?Infinity:level===1?3:2;
          const rows=b.rows.length>keepH+keepT+1?[...b.rows.slice(0,keepH),{omit:b.rows.length-keepH-keepT},...b.rows.slice(-keepT)]:b.rows;
          for(const x of rows)out.push(x.omit?(en?`… (${x.omit} similar rows omitted)`:`… (${x.omit} filas similares omitidas)`):(level>=3?x.plain:x.full));}
        if(p.merges)out.push(p.merges);}
      return out.join('\n');};
    let text='';for(let level=0;level<=3;level++){text=build(level);if(text.length<=max)return text;}
    return text.slice(0,max);
  }
  // ===== PROMPT, RESPUESTA Y PREGUNTAS =====
  const SCHEMA={summary:'',docType:'',sections:[{name:'',kind:'header|table|footer|other',sheet:'',from:1,to:1}],
    fields:[{id:'',name:'',concept:'',desc:'',type:'text|number|date|percent',sheet:'',cell:'B3',label:'A3',value:'',required:false,confidence:'high|medium|low',why:''}],
    tables:[{id:'',name:'',concept:'',desc:'',sheet:'',headerRow:5,firstRow:6,totalRow:0,confidence:'high|medium|low',why:'',cols:[{id:'',name:'',concept:'',col:'A',type:'text|number|date|percent',required:false}],totals:[{col:'E',formula:'SUM(E6:E19)',desc:''}],validations:[{rule:'',desc:''}]}],
    validations:[{rule:'',desc:''}],questions:[{id:'q1',text:'',options:['',''],about:''}]};
  function aiPrompt(opts) {
    const en=(opts&&opts.lang)==='en',concepts=CONCEPTS.map(c=>`${c.k} (${en?c.en:c.es})`).join(', ');
    const system=en?[
      'You are an expert in accounting and financial templates (Excel, CSV, PDF, Word). You receive a description of a file and must work out which parts the user will fill in later, so other apps can fill it automatically.',
      'How to read the description: each sheet comes as "## Sheet" with its used range; blocks of consecutive rows are separated by "-- rows a-b --"; each cell is REF=value {marks}: b bold, i italic, bg filled background, imp amount format, fecha date, % percent, num number, f:=formula, m:merged range.',
      'Rules:',
      '1. Single fields: a label (usually bold or filled) with the value cell to its RIGHT or BELOW. "cell" is the VALUE cell (even if it is empty now), "label" the label cell. Never point a field at the label itself.',
      '2. Repeating tables: a header row (bold/filled texts side by side) followed by data rows; headerRow = header row, firstRow = first data row (example rows count as data), cols = the table columns with their letter. If there is a totals row (Total, Suma, SUM formulas), give totalRow and totals [{col, formula}].',
      '3. Do not turn cells with formulas into fields to fill (they are calculated); mention them in totals or validations.',
      '4. Types: number for amounts and quantities, date for dates, percent for %, text for the rest. required=true for what the document cannot do without (date, company, amounts, accounts).',
      '5. Use these common concepts in "concept" when they fit (key only): '+concepts+'. Otherwise leave concept empty or use a short snake_case key.',
      '6. validations: business checks the filled document must meet (e.g. sum(debit)=sum(credit), total = base + VAT, date within the period).',
      '7. confidence per field/table: high (clear label and position), medium (likely), low (a guess); "why" in one short sentence.',
      '8. If something is ambiguous and would change the result (two possible tables, a field without a clear label, units…), add a question in questions (short, with options when possible). Ask at most 4.',
      '9. sections: header/table/footer blocks with their rows. summary: 1-2 sentences of what the document is; docType: short type (e.g. "journal entry request").',
      'Short example: "A3=Date {b} | B3=31/01/2024 {fecha}" → field {name:"Date", concept:"fecha", cell:"B3", label:"A3", type:"date", confidence:"high"}. "A6=Account {b,bg} | B6=Debit {b,bg} | C6=Credit {b,bg}" followed by rows 7-12 and "A13=Total {b} | B13=0 {f:=SUM(B7:B12)}" → table headerRow 6, firstRow 7, totalRow 13, cols A cuenta, B debe, C haber, totals B and C, validation sum(debe)=sum(haber).',
      'Answer ONLY with valid JSON (no markdown), using this schema:'
    ].join('\n'):[
      'Eres un experto en plantillas contables y financieras (Excel, CSV, PDF, Word). Recibes la descripción de un archivo y debes deducir qué partes rellenará el usuario más adelante, para que otras apps puedan rellenarlo solas.',
      'Cómo leer la descripción: cada hoja viene como «## Hoja» con su rango usado; los bloques de filas seguidas se separan con «-- filas a-b --»; cada celda es REF=valor {marcas}: b negrita, i cursiva, bg fondo de color, imp formato de importe, fecha, % porcentaje, num número, f:=fórmula, m:rango combinado.',
      'Reglas:',
      '1. Campos sueltos: una etiqueta (normalmente en negrita o con fondo) con la celda del valor a su DERECHA o DEBAJO. «cell» es la celda del VALOR (aunque ahora esté vacía) y «label» la de la etiqueta. Nunca apuntes un campo a la propia etiqueta.',
      '2. Tablas repetidas: una fila de cabecera (textos en negrita/fondo uno al lado del otro) seguida de filas de datos; headerRow = fila de cabecera, firstRow = primera fila de datos (las filas de ejemplo cuentan como datos), cols = columnas de la tabla con su letra. Si hay fila de totales (Total, Suma, fórmulas SUM), indica totalRow y totals [{col, formula}].',
      '3. No conviertas en campos a rellenar las celdas con fórmula (se calculan); menciónalas en totals o validations.',
      '4. Tipos: number para importes y cantidades, date para fechas, percent para %, text para lo demás. required=true para lo imprescindible (fecha, sociedad, importes, cuentas).',
      '5. Usa en «concept» estos conceptos comunes cuando encajen (solo la clave): '+concepts+'. Si no encaja ninguno, déjalo vacío o usa una clave corta en snake_case.',
      '6. validations: comprobaciones de negocio que debe cumplir el documento relleno (p. ej. suma(debe)=suma(haber), total = base + IVA, fecha dentro del periodo).',
      '7. confidence por campo/tabla: high (etiqueta y posición claras), medium (probable), low (suposición); «why» en una frase corta.',
      '8. Si algo es ambiguo y cambia el resultado (dos tablas posibles, un campo sin etiqueta clara, unidades…), añade una pregunta en questions (corta, con opciones cuando se pueda). Como mucho 4.',
      '9. sections: bloques cabecera/tabla/pie con sus filas. summary: 1-2 frases de qué es el documento; docType: tipo corto (p. ej. «solicitud de asiento»).',
      'Ejemplo breve: «A3=Fecha {b} | B3=2024-01-31 {fecha}» → campo {name:"Fecha", concept:"fecha", cell:"B3", label:"A3", type:"date", confidence:"high"}. «A6=Cuenta {b,bg} | B6=Debe {b,bg} | C6=Haber {b,bg}» seguido de las filas 7-12 y «A13=Total {b} | B13=0 {f:=SUM(B7:B12)}» → tabla headerRow 6, firstRow 7, totalRow 13, cols A cuenta, B debe, C haber, totals B y C, validación suma(debe)=suma(haber).',
      'Responde SOLO con JSON válido (sin markdown), con este esquema:'
    ].join('\n');
    const schema=JSON.stringify(SCHEMA);
    return {system:system+'\n'+schema,schema};
  }
  // Mensajes para aiAsk. opts: lang, fileName, kind, sentFile, examples (texto), previous (interpretación), answers [{q,a}], maxChars
  function aiRequest(parsed,opts) {
    opts=opts||{};const en=opts.lang==='en',p=aiPrompt(opts),u=[];
    u.push((en?'File: ':'Archivo: ')+(opts.fileName||'')+(opts.kind?` (${opts.kind})`:''));
    if(opts.sentFile)u.push(en?'If you receive the original file attached, use it together with the description (layout, fonts, positions); if not, rely on the description.':'Si recibes el archivo original adjunto, úsalo junto con la descripción (maquetación, letras, posiciones); si no, usa la descripción.');
    u.push('',en?'### Content':'### Contenido',describe(parsed,{maxChars:opts.maxChars||60000,lang:opts.lang}));
    if(opts.examples)u.push('',en?'### Previous corrections by the user in similar files (follow them when they apply)':'### Correcciones anteriores del usuario en archivos parecidos (síguelas cuando apliquen)',opts.examples);
    if(opts.previous){const prev=Object.assign({},opts.previous);delete prev.questions;u.push('',en?'### Your previous interpretation':'### Tu interpretación anterior',JSON.stringify(prev));}
    if(opts.answers&&opts.answers.length)u.push('',en?'### User answers to your questions (apply them and return the complete corrected interpretation; ask again only if something is still unclear)':'### Respuestas del usuario a tus preguntas (aplícalas y devuelve la interpretación completa corregida; vuelve a preguntar solo si algo sigue sin estar claro)',...opts.answers.map(x=>`- ${x.q} → ${x.a}`));
    u.push('',en?'Return only the JSON.':'Devuelve solo el JSON.');
    return {system:p.system,user:u.join('\n')};
  }
  // JSON tolerante: quita ```json, toma el primer objeto {…} equilibrado y admite comas finales.
  function parseAi(text) {
    let s=String(text||'').trim();const fence=s.match(/```(?:json)?\s*([\s\S]*?)```/i);if(fence)s=fence[1].trim();
    const i=s.indexOf('{');if(i<0)throw new Error(t('La IA no devolvió JSON.','The AI did not return JSON.'));
    let depth=0,inStr=false,esc=false,end=-1;
    for(let k=i;k<s.length;k++){const ch=s[k];if(inStr){if(esc)esc=false;else if(ch==='\\')esc=true;else if(ch==='"')inStr=false;continue;}if(ch==='"')inStr=true;else if(ch==='{')depth++;else if(ch==='}'){depth--;if(!depth){end=k;break;}}}
    const body=end>0?s.slice(i,end+1):s.slice(i);
    try{return JSON.parse(body);}catch(e){try{return JSON.parse(body.replace(/,\s*([}\]])/g,'$1'));}catch(_){throw new Error(t('La respuesta de la IA no es un JSON válido: ','The AI answer is not valid JSON: ')+e.message);}}
  }
  // Normaliza la respuesta (ids únicos, tipos, confianza, columnas en mayúsculas, preguntas). Compatible con respuestas antiguas.
  function normalizeAi(o) {
    o=o&&typeof o==='object'?o:{};const rid=()=>Math.random().toString(36).slice(2,10),TYPES=['text','number','date','percent'],CONF=['high','medium','low'];
    const conf=v=>{v=String(v||'').toLowerCase();return CONF.includes(v)?v:v==='alta'?'high':v==='media'?'medium':v==='baja'?'low':'';};
    const seen=new Set(),uid=x=>{let v=String(x||'').trim()||rid();while(seen.has(v))v=rid();seen.add(v);return v;};
    const col=v=>String(v||'').toUpperCase().replace(/[^A-Z]/g,'');
    const fields=(Array.isArray(o.fields)?o.fields:[]).filter(f=>f&&typeof f==='object').map(f=>{const x=Object.assign({},f);x.id=uid(f.id);x.type=TYPES.includes(f.type)?f.type:'text';x.confidence=conf(f.confidence);x.cell=f.cell?String(f.cell).replace(/\$/g,'').replace(/^.*!/,'').toUpperCase():null;x.required=!!f.required;x.value=f.value==null?'':String(f.value);x.sheet=f.sheet==null?'':String(f.sheet);x.name=String(f.name||f.concept||'');x.why=String(f.why||'');return x;});
    const tables=(Array.isArray(o.tables)?o.tables:[]).filter(tb=>tb&&typeof tb==='object').map(tb=>{const x=Object.assign({},tb);x.id=uid(tb.id);x.confidence=conf(tb.confidence);x.headerRow=+tb.headerRow||0;x.firstRow=+tb.firstRow||(x.headerRow?x.headerRow+1:2);x.totalRow=+tb.totalRow||0;x.sheet=tb.sheet==null?'':String(tb.sheet);x.name=String(tb.name||tb.concept||'');x.why=String(tb.why||'');
      const cs=new Set();x.cols=(Array.isArray(tb.cols)?tb.cols:[]).filter(c=>c&&typeof c==='object').map(c=>{const y=Object.assign({},c);let v=String(c.id||'').trim()||rid();while(cs.has(v))v=rid();cs.add(v);y.id=v;y.col=col(c.col);y.type=TYPES.includes(c.type)?c.type:'text';y.name=String(c.name||c.concept||y.col);return y;}).filter(c=>c.col);
      x.totals=(Array.isArray(tb.totals)?tb.totals:[]).filter(Boolean).map(z=>({col:col(z.col),formula:String(z.formula||''),desc:String(z.desc||'')}));
      x.validations=(Array.isArray(tb.validations)?tb.validations:[]).filter(Boolean).map(z=>({rule:String(z.rule||''),desc:String(z.desc||'')}));return x;});
    const questions=(Array.isArray(o.questions)?o.questions:[]).filter(q=>q&&(q.text||q.question)).slice(0,6).map((q,i)=>({id:String(q.id||'q'+(i+1)),text:String(q.text||q.question),options:(Array.isArray(q.options)?q.options:[]).map(String).filter(Boolean).slice(0,6),about:String(q.about||'')}));
    const validations=(Array.isArray(o.validations)?o.validations:[]).filter(Boolean).map(z=>({rule:String(z.rule||''),desc:String(z.desc||'')}));
    const sections=(Array.isArray(o.sections)?o.sections:[]).filter(Boolean).map(z=>({name:String(z.name||''),kind:String(z.kind||'other'),sheet:String(z.sheet||''),from:+z.from||0,to:+z.to||0}));
    return {summary:String(o.summary||''),docType:String(o.docType||''),fields,tables,questions,validations,sections};
  }
  // ===== BANCO DE CORRECCIONES =====
  const words=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().split(/[^a-z0-9]+/).filter(w=>w.length>=3);
  // Ejemplos del banco más parecidos al archivo (etiquetas y hojas en común); n por defecto 5.
  function similarExamples(bank,parsed,n) {
    if(!Array.isArray(bank)||!bank.length||!parsed)return [];
    const doc=new Set(),sheets=new Set();
    for(const sh of parsed.sheets||[]){sheets.add(norm(sh.name));let k=0;for(const row of sh.rows||[]){if(!row)continue;for(const x of row){if(x&&typeof x.v==='string'){words(x.v).forEach(w=>doc.add(w));if(++k>3000)break;}}if(k>3000)break;}}
    words(parsed.text||'').slice(0,4000).forEach(w=>doc.add(w));
    return bank.map(e=>{const ws=[...new Set([...words(e.label),...words(e.name),...words(e.header)])];if(!ws.length)return {e,score:0};const hit=ws.filter(w=>doc.has(w)).length;return {e,score:hit/ws.length+(e.sheet&&sheets.has(norm(e.sheet))?.15:0)};})
      .filter(x=>x.score>=.34).sort((a,b)=>b.score-a.score||String(b.e.at||'').localeCompare(String(a.e.at||''))).slice(0,n||5).map(x=>x.e);
  }
  function exampleText(e,lang) {
    const en=lang==='en',q=s=>'«'+String(s||'')+'»';
    if(e.kind==='table')return en?`- Header ${q(e.header)} (row ${e.headerRow}, sheet ${q(e.sheet)}) is the table ${q(e.name)}${e.concept?' concept '+e.concept:''}; data from row ${e.firstRow}.`:`- La cabecera ${q(e.header)} (fila ${e.headerRow}, hoja ${q(e.sheet)}) es la tabla ${q(e.name)}${e.concept?' concepto '+e.concept:''}; datos desde la fila ${e.firstRow}.`;
    if(e.kind==='col')return en?`- In table ${q(e.table)}, column ${e.col} titled ${q(e.label)} is ${q(e.name)}${e.concept?' concept '+e.concept:''}${e.type?' type '+e.type:''}.`:`- En la tabla ${q(e.table)}, la columna ${e.col} titulada ${q(e.label)} es ${q(e.name)}${e.concept?' concepto '+e.concept:''}${e.type?' tipo '+e.type:''}.`;
    if(e.kind==='remove')return en?`- Label ${q(e.label)} is NOT a field to fill.`:`- La etiqueta ${q(e.label)} NO es un campo a rellenar.`;
    const was=e.was&&Object.keys(e.was).length?(en?' (the AI had proposed ':' (la IA había propuesto ')+Object.entries(e.was).map(([k,v])=>k+'='+v).join(', ')+')':'';
    return en?`- Label ${q(e.label)} → field ${q(e.name)}${e.concept?' concept '+e.concept:''}${e.type?' type '+e.type:''}, value in the cell ${e.where||'next to the label'}${was}.`:`- Etiqueta ${q(e.label)} → campo ${q(e.name)}${e.concept?' concepto '+e.concept:''}${e.type?' tipo '+e.type:''}, valor en la celda ${e.where||'junto a la etiqueta'}${was}.`;
  }
  // Posición relativa del valor respecto de la etiqueta (derecha / debajo), para que el ejemplo sirva en otros archivos.
  function relPos(parsed,sheet,ref) {
    const sh=(parsed&&parsed.sheets||[]).find(s=>s.name===sheet)||(parsed&&parsed.sheets||[])[0],p=cellParts(ref);if(!sh||!p)return '';
    const txt=(r,c)=>{const x=sh.rows[r-1]&&sh.rows[r-1][c-1];return x&&typeof x.v==='string'&&x.v.trim()&&!PURE_NUM.test(x.v.trim());};
    for(let c=p.c-1;c>=Math.max(1,p.c-4);c--)if(txt(p.r,c))return t(p.c-c===1?'de la derecha':`${p.c-c} a la derecha`,p.c-c===1?'to the right':`${p.c-c} to the right`);
    for(let r=p.r-1;r>=Math.max(1,p.r-3);r--)if(txt(r,p.c))return t(p.r-r===1?'de debajo':`${p.r-r} por debajo`,p.r-r===1?'below':`${p.r-r} below`);
    return '';
  }
  // ===== BIBLIOTECA =====
  // Nube solo si SuiteCloud está activo (espera un poco si está conectando); si no, almacén local.
  const cloudNow = () => { const C=W.SuiteCloud; try { return !!(C?.rpc && typeof C.active==='function' && C.active()); } catch(_) { return false; } };
  async function cloudReady() { const C=W.SuiteCloud; if(!C?.rpc)return false; try { for(let i=0;i<40&&typeof C.connecting==='function'&&C.connecting();i++)await new Promise(r=>setTimeout(r,200)); } catch(_) {} return cloudNow(); }
  function localDocs() { try{const a=JSON.parse(W.localStorage?.getItem('suite-interp-local')||'[]');return Array.isArray(a)?a:[];}catch(_){return [];} }
  const conceptsOf = x => [...new Set([...(x.fields||[]).map(f=>f.concept),...(x.tables||[]).flatMap(tb=>[tb.concept,...(tb.cols||[]).map(c=>c.concept)])].filter(Boolean))];
  async function list() {
    if(await cloudReady()){const result=await W.SuiteCloud.rpc('list','interpretacion');return (result?.docs||[]).map(d=>{const o={id:d.id,name:d.name,updated:d.updated,owner:d.owner,role:d.role};for(const k of ['kind','docType','concepts'])if(d[k]!=null)o[k]=d[k];return o;});}
    return localDocs().map(d=>({id:d.id,name:d.name,updated:d.updated,owner:d.owner||'',role:d.role||'owner',kind:d.file?.kind||'',docType:d.docType||'',concepts:conceptsOf(d)}));
  }
  // Devuelve el contenido con .id = id del documento (el id no se guarda dentro del contenido de la nube).
  async function load(id) {
    if(id==null||id==='')return null;id=String(id);
    if(id.startsWith('local:')){const d=localDocs().find(d=>d.id===id);return d?{...d,id}:null;}
    if(!await cloudReady())return null;const result=await W.SuiteCloud.rpc('open',id);let content=result?.content;
    if(typeof content==='string')content=content?JSON.parse(content):null;
    return content&&typeof content==='object'?{...content,id}:null;
  }
  // Solo sin SuiteCloud activo (con nube devuelve null y no toca nada).
  function saveLocal(interp) {
    if(!interp||cloudNow())return null;
    const docs=localDocs(), id=String(interp.id||'').startsWith('local:')?interp.id:'local:'+Date.now().toString(36)+Math.random().toString(36).slice(2,7);interp.id=id;const doc={...interp,id};const at=docs.findIndex(d=>d.id===id);if(at>=0)docs[at]=doc;else docs.push(doc);W.localStorage?.setItem('suite-interp-local',JSON.stringify(docs));return id;
  }
  async function notify(msg) { try { if(typeof W.uiAlert==='function') await W.uiAlert(msg); else console.warn(msg); } catch(_) {} }

  // ===== DIÁLOGOS =====
  let dialogCss=false;
  function ensureDialogCss(){if(dialogCss||!W.document)return;dialogCss=true;const style=W.document.createElement('style');style.textContent='.si-backdrop{position:fixed;inset:0;z-index:5000;background:#0008;display:grid;place-items:center;padding:16px}.si-panel{box-sizing:border-box;background:var(--panel,#fff);color:var(--ink,#20252b);border:1px solid var(--line,#d4d8dc);border-radius:12px;width:min(760px,96vw);max-height:90vh;overflow:auto;padding:20px;font:14px system-ui;box-shadow:0 12px 50px #0004}.si-panel *{box-sizing:border-box}.si-panel h2{margin:0 0 14px}.si-panel input,.si-panel select{font:inherit;padding:8px;border:1px solid var(--line,#d4d8dc);border-radius:6px;color:inherit;background:var(--panel,#fff)}.si-panel button{font:inherit;padding:8px 14px;border:1px solid var(--line,#d4d8dc);border-radius:6px;background:var(--panel,#fff);color:inherit;cursor:pointer}.si-panel button.si-primary{background:var(--accent,#167d75);color:white}.si-row{padding:10px 0;border-bottom:1px solid var(--line,#d4d8dc)}.si-meta{opacity:.72;font-size:12px}.si-warn{color:#a44900}.si-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:16px}.si-maprow{display:grid;grid-template-columns:minmax(150px,1fr) minmax(210px,1fr) minmax(130px,1fr);gap:8px;align-items:center;padding:7px 0;border-bottom:1px solid var(--line,#d4d8dc)}';(W.document.head||W.document.documentElement).appendChild(style);}
  // opts.onOpen(root) al abrir; opts.validate(root) → true para cerrar con «Elegir» (si da false el diálogo sigue abierto).
  function openDialog(title,body,opts={}){if(!W.document)return Promise.resolve(null);ensureDialogCss();return new Promise(resolve=>{const root=W.document.createElement('div');root.className='si-backdrop';root.innerHTML=`<section class="si-panel" role="dialog" aria-modal="true"><h2>${enc(title)}</h2>${body}<div class="si-actions"><button type="button" data-cancel>${enc(t('Cancelar','Cancel'))}</button><button type="button" class="si-primary" data-ok>${enc(t('Elegir','Choose'))}</button></div></section>`;W.document.body.appendChild(root);let closed=false,busy=false;const done=yes=>{if(closed)return;closed=true;W.document.removeEventListener('keydown',key);root.remove();resolve(yes?root:null);},key=e=>{if(e.key==='Escape')done(false);};W.document.addEventListener('keydown',key);root.addEventListener('click',async e=>{if(e.target===root||e.target.closest('[data-cancel]'))done(false);else if(e.target.closest('[data-ok]')){if(busy)return;if(opts.validate){busy=true;const btn=root.querySelector('[data-ok]');btn.disabled=true;let ok=false;try{ok=await opts.validate(root);}catch(_){ok=false;}busy=false;btn.disabled=false;if(!ok)return;}done(true);}});try{opts.onOpen?.(root);}catch(_){}});}
  // Lista con list() (sin abrir cada documento) y carga solo la elegida; si falla o no es rellenable avisa y deja elegir otra.
  async function pick(opts={}){
    if(!W.document)return null;const fillable=!!opts.fillable, need=opts.need||[];let docs;
    try{docs=await list();}catch(e){await notify(t('No se pudo leer la lista de plantillas: ','Could not read the template list: ')+(e?.message||e));return null;}
    if(fillable)docs=docs.filter(d=>!d.kind||FILLABLE.includes(d.kind));
    let chosen=null;
    const body=`<input data-search placeholder="${enc(t('Buscar…','Search…'))}" style="width:100%"><div data-list></div><div class="si-warn" data-msg></div>`;
    const render=root=>{const box=root.querySelector('[data-list]'),q=norm(root.querySelector('[data-search]').value);box.innerHTML='';const shown=docs.filter(d=>!q||norm(d.name).includes(q));if(!shown.length){box.innerHTML=`<div class="si-row si-meta">${enc(docs.length?t('Nada coincide con la búsqueda.','Nothing matches the search.'):t('No hay plantillas interpretadas.','There are no interpreted templates.'))}</div>`;return;}
      for(const d of shown){const missing=Array.isArray(d.concepts)?need.filter(n=>!d.concepts.includes(n)):[],meta=[d.docType||d.kind||'',fmtDate(d.updated),d.owner||''].filter(Boolean).join(' · '),row=W.document.createElement('div');row.className='si-row';row.innerHTML=`<label><input type="radio" name="si-pick" value="${enc(d.id)}"> <b>${enc(d.name||'')}</b></label>${meta?`<div class="si-meta">${enc(meta)}</div>`:''}${missing.length?`<div class="si-warn">${enc(t('Faltan conceptos: ','Missing concepts: '))}${enc(missing.join(', '))}</div>`:''}`;box.appendChild(row);}};
    const validate=async root=>{const msg=root.querySelector('[data-msg]'),id=root.querySelector('input[name="si-pick"]:checked')?.value||'';if(!id){msg.textContent=t('Elige una plantilla.','Choose a template.');return false;}
      msg.textContent=t('Abriendo…','Opening…');let x=null;try{x=await load(id);}catch(_){x=null;}
      if(!x){msg.textContent=t('No se pudo abrir esa plantilla; prueba de nuevo o elige otra.','That template could not be opened; try again or choose another.');return false;}
      if(fillable&&!FILLABLE.includes(x.file?.kind)){msg.textContent=t('Esa plantilla no se puede rellenar (solo Excel o CSV).','That template cannot be filled (Excel or CSV only).');return false;}
      msg.textContent='';chosen=x;return true;};
    const done=await openDialog(opts.title||t('Plantillas interpretadas','Interpreted templates'),body,{validate,onOpen:root=>{render(root);root.querySelector('[data-search]').addEventListener('input',()=>render(root));}});
    return done?chosen:null;
  }
  async function mapDialog(opts={}){const interp=opts.interp||{},sources=opts.sources||{},map=JSON.parse(JSON.stringify(opts.map||autoMap(interp,sources))),rows=[];for(const f of interp.fields||[])rows.push({type:'field',id:f.id,name:f.name,arr:sources.fields||[],value:map.fields?.[f.id]||''});for(const tb of interp.tables||[]){const chosen=(sources.tables||[]).find(x=>x.k===map.tables?.[tb.id]?.src),tabs=sources.tables||[];rows.push({type:'table',id:tb.id,name:tb.name,arr:tabs,value:map.tables?.[tb.id]?.src||''});for(const c of tb.cols||[])rows.push({type:'col',id:c.id,parent:tb.id,name:`${tb.name} · ${c.name}`,arr:chosen?.cols||[],value:map.tables?.[tb.id]?.cols?.[c.id]||''});}const html=rows.map((r,i)=>{const value=r.value.startsWith('=')?'__fixed':r.value,options=`<option value="">${enc(t('(vacío)','(empty)'))}</option>${r.arr.map(x=>`<option value="${enc(x.k)}" ${value===x.k?'selected':''}>${enc(x.label||x.k)}</option>`).join('')}<option value="__fixed" ${value==='__fixed'?'selected':''}>${enc(t('Texto fijo…','Fixed text…'))}</option>`;return `<div class="si-maprow"><span>${enc(r.name||'')}</span><select data-i="${i}">${options}</select><input data-fixed="${i}" style="display:${value==='__fixed'?'block':'none'}" value="${enc(r.value.startsWith('=')?r.value.slice(1):'')}" placeholder="${enc(t('Texto fijo','Fixed text'))}"></div>`;}).join('');const pending=openDialog(t('Correspondencias','Mappings'),html);await new Promise(r=>setTimeout(r,0));const root=W.document?.querySelector('.si-backdrop:last-child');if(!root)return null;root.querySelectorAll('select[data-i]').forEach(sel=>sel.addEventListener('change',()=>{root.querySelector(`[data-fixed="${sel.dataset.i}"]`).style.display=sel.value==='__fixed'?'block':'none';}));const done=await pending;if(!done)return null;for(let i=0;i<rows.length;i++){const r=rows[i],sel=root.querySelector(`select[data-i="${i}"]`);let v=sel.value;if(v==='__fixed')v='='+root.querySelector(`[data-fixed="${i}"]`).value;if(r.type==='field'){map.fields||={};map.fields[r.id]=v;}else if(r.type==='table'){map.tables||={};map.tables[r.id]||={cols:{}};map.tables[r.id].src=v;}else{map.tables||={};map.tables[r.parent]||={cols:{}};map.tables[r.parent].cols||={};map.tables[r.parent].cols[r.id]=v;}}return map;}

  W.SuiteInterp = {CONCEPTS,t,setT,unzip,zip,read,describe,aiPrompt,aiRequest,parseAi,normalizeAi,fill,list,load,saveLocal,pick,autoMap,mapDialog,apply,
    render,sheetHtml,docHtml,preview,overlaysOf,formatValue,cellText,evaluate,labelFor,relPos,similarExamples,exampleText,loadPdfJs,colName,colNum,cellParts};
})();
/* @@interp-end */
