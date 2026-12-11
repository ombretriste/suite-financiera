#!/usr/bin/env python3
"""Genera apps-script/Index.html (la app de los administradores) y apps-script/Form.html (el formulario de los
responsables) a partir de ../index.html y ../form.html.

Google Apps Script (HtmlService) procesa la página antes de mostrarla y puede alterar el código JavaScript
(error «Invalid or unexpected token»). Por eso el código de cada página se mete en base64 (solo caracteres ASCII,
que no se tocan) y la página lo descodifica y lo ejecuta al abrirse."""
import base64, pathlib, re

here = pathlib.Path(__file__).resolve().parent


def build(src_name, out_name):
    src = (here.parent / src_name).read_text(encoding='utf-8')
    scripts = list(re.finditer(r'<script>\n(.*?)</script>', src, re.S))
    main = max(scripts, key=lambda m: len(m.group(1)))   # el script de la página (el más largo)
    b64 = base64.b64encode(main.group(1).encode('utf-8')).decode('ascii')
    lines = '\n'.join(b64[i:i + 120] for i in range(0, len(b64), 120))
    loader = ('<script type="text/plain" id="app-code">\n' + lines + '\n</script>\n<script>\n'
              '// código en base64: se descodifica (UTF-8) y se ejecuta como script\n'
              '(function(){ var t = document.getElementById("app-code").textContent.replace(/\\s+/g, ""), b = atob(t), u = new Uint8Array(b.length);\n'
              '  for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);\n'
              '  var s = document.createElement("script"); s.textContent = new TextDecoder("utf-8").decode(u); document.body.appendChild(s); })();\n'
              '</script>')
    out = src[:main.start()] + loader + src[main.end():]
    out = out.replace('<!doctype html>', f'<!doctype html>\n<!-- Archivo generado por build.py a partir de ../{src_name}: no lo edites a mano -->', 1)
    (here / out_name).write_text(out, encoding='utf-8')
    print(f'{out_name} generado:', len(out), 'bytes; ASCII:', all(ord(c) < 128 for c in lines))


build('index.html', 'Index.html')
build('form.html', 'Form.html')
