#!/usr/bin/env python3
"""Genera apps-script/Index.html a partir de ../index.html.

Google Apps Script (HtmlService) procesa la página antes de mostrarla y puede alterar el código JavaScript
(error «Invalid or unexpected token»). Por eso el código de la app se mete en base64 (solo caracteres ASCII,
que no se tocan) y la página lo descodifica y lo ejecuta al abrirse, dentro de una función para que sus nombres
no choquen con los que pone Google en la página."""
import base64, pathlib, re

here = pathlib.Path(__file__).resolve().parent
src = (here.parent / 'index.html').read_text(encoding='utf-8')
scripts = list(re.finditer(r'<script>\n(.*?)</script>', src, re.S))
main = max(scripts, key=lambda m: len(m.group(1)))   # el script de la app (el más largo)
# cliente del almacén en la nube de la Suite Financiera (suite/store/cloud.js): solo en la versión de Apps Script
cloud = (here.parent.parent / 'suite' / 'store' / 'cloud.js').read_text(encoding='utf-8')
code = cloud + '\n(function(){\n' + main.group(1) + '\n})();\n'
b64 = base64.b64encode(code.encode('utf-8')).decode('ascii')
lines = '\n'.join(b64[i:i + 120] for i in range(0, len(b64), 120))
loader = ('<script type="text/plain" id="app-code">\n' + lines + '\n</script>\n<script>\n'
          '// código de la app en base64: se descodifica (UTF-8) y se ejecuta como script\n'
          '(function(){ var t = document.getElementById("app-code").textContent.replace(/\\s+/g, ""), b = atob(t), u = new Uint8Array(b.length);\n'
          '  for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);\n'
          '  var s = document.createElement("script"); s.textContent = new TextDecoder("utf-8").decode(u); document.body.appendChild(s); })();\n'
          '</script>')
out = src[:main.start()] + loader + src[main.end():]
out = out.replace('<!doctype html>', '<!doctype html>\n<!-- Archivo generado por build.py a partir de ../index.html: no lo edites a mano -->', 1)
(here / 'Index.html').write_text(out, encoding='utf-8')
print('Index.html generado:', len(out), 'bytes; ASCII:', all(ord(c) < 128 for c in lines))
