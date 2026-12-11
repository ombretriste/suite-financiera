#!/usr/bin/env python3
"""Copia suite/panel/kit.js (análisis + panel comunes) en las apps, entre /* @@kit-start */ y /* @@kit-end */.
Si la app aún no lo tiene, lo pone justo después del bloque de diálogos (/* @@dialogs-end */).
Ejecútalo después de cambiar kit.js:  python3 apply_kit.py   (y luego los build.py de cada app y de la suite)"""
import pathlib, re
here = pathlib.Path(__file__).resolve().parent
root = here.parent.parent
kit = (here / 'kit.js').read_text(encoding='utf-8').strip() + '\n'
for app in ['modelocaja', 'escalacion', 'consolidacion']:
    p = root / app / 'index.html'
    s = p.read_text(encoding='utf-8')
    if '/* @@kit-start */' in s:
        s2 = re.sub(r'/\* @@kit-start \*/.*?/\* @@kit-end \*/\n', lambda m: kit, s, count=1, flags=re.S)
    else:
        mark = '/* @@dialogs-end */\n'
        assert mark in s, app + ': no tiene el bloque de diálogos'
        s2 = s.replace(mark, mark + kit, 1)
    if s2 != s:
        p.write_text(s2, encoding='utf-8')
    print('%-14s kit %s' % (app, 'actualizado' if s2 != s else 'sin cambios'))
