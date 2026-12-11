#!/usr/bin/env python3
"""Copia suite/store/dialogs.js (ventanas de aviso propias) al principio del script principal de cada app, entre las
marcas @@dialogs. Si ya está, lo sustituye por la versión actual. Uso: python3 apply_dialogs.py"""
import pathlib, re
root = pathlib.Path(__file__).resolve().parent.parent.parent
mod = (root / 'suite' / 'store' / 'dialogs.js').read_text(encoding='utf-8').rstrip() + '\n'
block = '/* @@dialogs-start */\n' + mod + '/* @@dialogs-end */\n'
for rel in ['consolidacion/index.html', 'escalacion/index.html', 'intereses/index.html', 'calendario/index.html',
            'auditoria/index.html', 'auditoria/form.html', 'graficos/index.html', 'suite/index.html']:
    p = root / rel; s = p.read_text(encoding='utf-8')
    if '/* @@dialogs-start */' in s:
        s = re.sub(r'/\* @@dialogs-start \*/\n.*?/\* @@dialogs-end \*/\n', lambda m: block, s, count=1, flags=re.S)
    else:
        scripts = list(re.finditer(r'<script>\n(.*?)</script>', s, re.S))
        m = max(scripts, key=lambda m: len(m.group(1)))
        at = m.start(1)
        pro = re.match(r'\s*([\'"])use strict\1;?[^\n]*\n', m.group(1))   # la directiva 'use strict' tiene que seguir siendo lo primero
        if pro: at += pro.end()
        s = s[:at] + block + s[at:]
    p.write_text(s, encoding='utf-8'); print('ok', rel)
