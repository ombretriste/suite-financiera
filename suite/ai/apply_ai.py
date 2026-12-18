#!/usr/bin/env python3
"""Copia el módulo común de IA a las apps y el diálogo al portal."""
import pathlib, re, sys
HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent.parent
APPS = ['consolidacion', 'flujoscaja', 'reportecierre', 'escalacion', 'modelocaja', 'interpretacion', 'graficos']
bad = [a for a in sys.argv[1:] if a not in APPS]
if bad: sys.exit('apps desconocidas: ' + ', '.join(bad))

def copy(path, marker, source, after_dialogs=False):
    text = path.read_text(encoding='utf-8')
    block = '/* @@' + marker + '-start */\n' + source.rstrip() + '\n/* @@' + marker + '-end */'
    pat = r'/\* @@' + marker + r'-start \*/.*?/\* @@' + marker + r'-end \*/'
    if after_dialogs:
        # Los bloques antiguos pudieron quedar fuera del documento. Retíralos
        # antes de insertar la versión común tras el cierre de diálogos.
        text = re.sub(pat, '', text, flags=re.S)
        hook = 'if(window.__suiteHook){document.querySelectorAll(\'[data-m="aiSettings"]\').forEach(x=>x.remove());}'
        text = re.sub(r'\n?if\(window\.__suiteHook\)\{document\.querySelectorAll\(.*?\.forEach\(x=>x\.remove\(\)\);\}', '', text)
        mark = '/* @@dialogs-end */'
        if mark not in text: raise SystemExit(str(path) + ': no tiene el bloque de diálogos')
        insert = mark + '\n' + block + '\n'
        # Mantén el ocultado del menú local con el bloque IA, dentro del script.
        if 'data-m="aiSettings"' in text:
            insert += hook + '\n'
        out = text.replace(mark, insert.rstrip('\n'), 1)
    elif re.search(pat, text, re.S):
        out = re.sub(pat, lambda _: block, text, count=1, flags=re.S)
    else:
        raise SystemExit(str(path) + ': no tiene marcadores de IA')
    if out != text: path.write_text(out, encoding='utf-8')
    return out != text

js = (HERE / 'ai.js').read_text(encoding='utf-8').strip()
gs = (HERE / 'ai.gs').read_text(encoding='utf-8').strip()
for app in sys.argv[1:] or APPS:
    if not (ROOT / app).is_dir():
        print(app + ': carpeta ausente, se omite')
        continue
    copy(ROOT / app / 'apps-script' / 'Code.gs', 'ai', gs)
    copy(ROOT / app / 'index.html', 'ai', js, True)
    # Puente: en las apps cuyo código vive dentro de una función, GAS/gas/STORE_KEY no son globales.
    ip = ROOT / app / 'index.html'
    it = ip.read_text(encoding='utf-8')
    if 'puente del módulo de IA' not in it:
        it2 = re.sub(r"(\nconst STORE_KEY = [^\n]*\n)", lambda m: m.group(1) + 'window.__aiEnv = {GAS, gas, STORE_KEY}; /* puente del módulo de IA */\n', it, count=1)
        if it2 == it:
            if app != 'interpretacion': raise SystemExit(app + ': no encuentro const STORE_KEY')
            print(app + ': STORE_KEY pendiente, se omite puente')
        else: ip.write_text(it2, encoding='utf-8')
    print(app + ': módulo IA copiado')

portal = ROOT / 'suite' / 'index.html'
s = portal.read_text(encoding='utf-8')
legacy = re.compile(r'function aiLocal\(\).*?(?=\nconst APP_VERSION\b)', re.S)
s2, n = (s, 0) if '/* @@ai-start */' in s else legacy.subn('', s, count=1)
if n: portal.write_text(s2, encoding='utf-8')
copy(portal, 'ai', js, True)
print('suite: diálogo IA copiado')
