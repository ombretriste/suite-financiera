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
    const result=[]; for(const m of wb.matchAll(/<(?:\w+:)?sheet\b([^>]*)\/?\s*>/g)){const a=m[1],name=xmlAttr(a,'name'),rid=xmlAttr(a,'r:id');if(name&&rel[rid])result.push({name,path:normalizePart('xl',rel[rid])});} return result;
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
  function parseXlsxSheet(xml, shared, styleInfo, name, path) {
    const rows=[];let maxR=0,maxC=0;
    for(const rw of parseRowsXml(sheetDataBody(xml))){
      const rn=rw.r;if(!rn||rn>2000)continue;const row=[];
      for(const cell of rw.cells){
        const a=cell.attrs,body=cell.inner,ci=cell.c;if(ci>60)continue;
        const typ=a.t||'n',vtag=(body.match(/<(?:\w+:)?v\b[^>]*>([\s\S]*?)<\/(?:\w+:)?v>/)||[])[1]||'',f=(body.match(/<(?:\w+:)?f\b[^>]*?(?<!\/)>([\s\S]*?)<\/(?:\w+:)?f>/)||[])[1]||'';let value=vtag?dec(vtag):'' ,type=typ;
        if(typ==='s'){value=shared[+vtag]??'';type='s';}else if(typ==='inlineStr'){value=runsText(body);type='s';}else if(typ==='b'){value=vtag==='1';type='b';}else if(typ==='n'||!typ){value=vtag===''?'':Number(vtag);type='n';const style=+(a.s||0),fmt=styleInfo.xfs[style]||0;if(vtag!==''&&dateFormat(styleInfo.formats[fmt],fmt)){value=parseDateSerial(vtag);type='d';}}else if(typ==='str')value=dec(vtag);
        row[ci-1]={v:value,t:type,f:f?dec(f):''};maxC=Math.max(maxC,ci);
      }
      rows[rn-1]=row;maxR=Math.max(maxR,rn);
    }
    const merges=[...xml.matchAll(/<(?:\w+:)?mergeCell\b[^>]*\bref="([^"]+)"/g)].map(m=>m[1]);
    return {name,rows,maxR,maxC,merges,path};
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
      const styleInfo=styleInfoOf(files), sheets=workbookSheets(files).map(s=>parseXlsxSheet(utf8.decode(files[s.path]||new Uint8Array()),strings,styleInfo,s.name,s.path));
      return {kind:'xlsx',sheets,text:'',paras:[],files};
    }
    if(ext==='docx'){
      const files=await unzip(buf),xml=utf8.decode(files['word/document.xml']||new Uint8Array()), paragraphs=[];
      for(const p of xml.matchAll(/<w:p\b[^>]*>([\s\S]*?)<\/w:p>/g))paragraphs.push([...p[1].matchAll(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g)].map(m=>dec(m[1])).join(''));
      const tables=[...xml.matchAll(/<w:tbl\b[^>]*>([\s\S]*?)<\/w:tbl>/g)].map(tb=>[...tb[1].matchAll(/<w:tr\b[^>]*>([\s\S]*?)<\/w:tr>/g)].map(tr=>[...tr[1].matchAll(/<w:tc\b[^>]*>([\s\S]*?)<\/w:tc>/g)].map(tc=>[...tc[1].matchAll(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g)].map(m=>dec(m[1])).join(''))));
      const text=paragraphs.filter(Boolean).join('\n')+(tables.length?'\n'+tables.map(tb=>tb.map(r=>r.join(' | ')).join('\n')).join('\n'):'');return {kind:'docx',sheets:[],text,paras:paragraphs.filter(Boolean),tables};
    }
    if(ext==='pdf'){const text=await parsePdf(buf);return {kind:'pdf',sheets:[],text,paras:text?text.split('\n'):[]};}
    throw new Error('Tipo de archivo no compatible: '+ext);
  }
  function describe(parsed,opts) {
    if(!parsed)return '';opts=opts||{};const lines=[];if(parsed.text)lines.push(parsed.text);
    for(const sh of parsed.sheets||[]){lines.push('['+sh.name+']');for(let r=0;r<sh.rows.length;r++){const cells=[];for(let c=0;c<(sh.rows[r]||[]).length;c++){const x=sh.rows[r][c];if(x&&x.v!==undefined&&x.v!=='')cells.push(cellRef(c+1,r+1)+'='+x.v);}if(cells.length)lines.push(cells.join(' | '));}if(sh.merges?.length)lines.push('merges: '+sh.merges.join(', '));}
    return lines.join('\n').slice(0,opts.maxChars??60000);
  }
  function aiPrompt() { return {system:'Interpreta el archivo y devuelve únicamente JSON con summary, docType, fields y tables. Usa los conceptos comunes cuando encajen.',schema:JSON.stringify({concepts:CONCEPTS,fields:[{id:'',name:'',concept:'',desc:'',type:'text|number|date|percent',sheet:'',cell:null,value:'',required:false}],tables:[{id:'',name:'',concept:'',desc:'',sheet:'',headerRow:1,firstRow:2,cols:[{id:'',name:'',concept:'',col:'A',type:'text'}]}]})}; }
  function parseAi(text) { text=String(text||'').trim().replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,'');return JSON.parse(text); }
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
  function freeZone(first,cols,rowCells) {
    const rows=[...rowCells.keys()].filter(r=>r>=first).sort((a,b)=>a-b), examples=[];let contiguous=true,prev=first-1;
    for(const r of rows){
      const cells=rowCells.get(r).filter(c=>c.content);
      if(r>prev+1&&r>first)contiguous=false;prev=r;
      if(!cells.length){if(r>first)contiguous=false;continue;}
      if(r===first){examples.push(r);continue;}
      if(contiguous&&cells.every(c=>cols.has(c.c)&&!c.formula)){examples.push(r);continue;}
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
      const z=freeZone(first,cols,rc);targets.push({tb,sh,rows,first,cols,examples:z.examples,at:z.at,insert:z.at==null?0:Math.max(0,rows.length-(z.at-first))});
    }
    // Inserta de abajo arriba para que los 'at' originales sigan valiendo.
    for(const x of [...targets].filter(x=>x.insert).sort((a,b)=>b.at-a.at))insertRows(ctx,x.sh,x.at,x.insert,x.first);
    const shift=(name,r)=>r+targets.filter(x=>x.insert&&x.sh.name===name&&x.at<=r).reduce((n,x)=>n+x.insert,0);
    // Filas de tabla: columnas sin dato quedan vacías en todas las filas escritas; ejemplos sobrantes se vacían (con estilo).
    for(const x of targets){
      const model=ctx.model(x.sh.path), base=shift(x.sh.name,x.first);
      x.rows.forEach((row,i)=>{for(const col of x.tb.cols||[]){const c=colNum(String(col.col||'').toUpperCase());if(c<1)continue;const [has,v]=pickVal(row||{},col);writeCell(ctx,model,c,base+i,has?v:'',has?col.type:null);}});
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

  W.SuiteInterp = {CONCEPTS,t,setT,unzip,zip,read,describe,aiPrompt,parseAi,fill,list,load,saveLocal,pick,autoMap,mapDialog,apply};
})();
/* @@interp-end */
