#!/usr/bin/env python3
"""Copia suite/panel/kit.js (análisis + panel comunes) en las apps, entre /* @@kit-start */ y /* @@kit-end */.
Si la app aún no lo tiene, lo pone justo después del bloque de diálogos (/* @@dialogs-end */).
Ejecútalo después de cambiar kit.js:  python3 apply_kit.py   (y luego los build.py de cada app y de la suite)
Con nombres de apps como argumentos solo actualiza esas:  python3 apply_kit.py reportecierre"""
import pathlib, re, sys
here = pathlib.Path(__file__).resolve().parent
root = here.parent.parent
kit = (here / 'kit.js').read_text(encoding='utf-8').strip() + '\n'
APPS = ['modelocaja', 'escalacion', 'consolidacion', 'reportecierre', 'flujoscaja']
bad = [a for a in sys.argv[1:] if a not in APPS]
if bad: sys.exit('apps desconocidas: ' + ', '.join(bad))
for app in sys.argv[1:] or APPS:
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
