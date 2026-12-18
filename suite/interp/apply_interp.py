#!/usr/bin/env python3
"""Copia el módulo de interpretación a las apps indicadas."""
import pathlib,re,sys
HERE=pathlib.Path(__file__).resolve().parent
ROOT=HERE.parent.parent
apps=sys.argv[1:] or ['interpretacion','consolidacion']
source=(HERE/'interp.js').read_text(encoding='utf-8').strip()
block='/* @@interp-start */\n'+source.split('/* @@interp-start */',1)[1].split('/* @@interp-end */',1)[0].strip()+'\n/* @@interp-end */'
pat=re.compile(r'/\* @@interp-start \*/[\s\S]*?/\* @@interp-end \*/')
for app in apps:
 p=ROOT/app/'index.html'
 if not p.exists(): raise SystemExit(str(p)+': no existe')
 s=p.read_text(encoding='utf-8')
 if pat.search(s): out=pat.sub(lambda _:block,s,count=1)
 else:
  mark='/* @@ai-end */'
  if mark not in s: raise SystemExit(str(p)+': no tiene @@ai-end')
  end=s.index(mark)+len(mark)
  hook=re.match(r"\s*if\(window\.__suiteHook\)\{[^\n]*\}",s[end:])
  if hook:end+=hook.end()
  out=s[:end]+'\n'+block+s[end:]
 p.write_text(out,encoding='utf-8');print(app+': módulo interpretación copiado')
