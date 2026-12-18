#!/usr/bin/env python3
"""Genera la Suite Financiera como UN proyecto de Apps Script de solo dos archivos: Code.gs e Index.html.

Lee (sin modificarlos) los archivos de cada app (../../<app>/index.html y ../../<app>/apps-script/Code.gs),
el portal (../index.html) y el enrutador (../server.gs), y escribe aquí:
  - Code.gs     el enrutador + el código de servidor de las seis apps, cada uno en su espacio de nombres (APP_<id>)
  - Index.html  el portal, con cada app (y el formulario de responsables de Gestión de Auditoría) empaquetada dentro:
                comprimida (gzip) y en base64, para que ocupe poco y HtmlService no altere su código

Ejecútalo después de cambiar cualquiera de las apps, el portal o el enrutador:  python3 build.py"""
import base64, gzip, json, pathlib, re

here = pathlib.Path(__file__).resolve().parent
suite = here.parent
root = suite.parent

APPS = ['consolidacion', 'escalacion', 'modelocaja', 'intereses', 'calendario', 'auditoria', 'graficos', 'flujoscaja', 'reportecierre', 'interpretacion']
NAMES = {'consolidacion': 'Modelo contable', 'escalacion': 'Escalación de Pagos', 'modelocaja': 'Modelo de caja', 'intereses': 'Intereses de Demora',
         'calendario': 'Calendario de Auditoría', 'auditoria': 'Gestión de Auditoría', 'graficos': 'Cuadros y Gráficos', 'flujoscaja': 'Flujos de caja', 'reportecierre': 'Reporte cierre', 'interpretacion': 'Modelo interpretación'}
# funciones de cada Code.gs que no se publican (se ejecutan desde el editor o son del modo independiente)
SKIP = {'doGet', 'enlaceAdministrador', 'nuevaClaveAdministrador'}


def b64lines(data):
    b = base64.b64encode(data).decode('ascii')
    return '\n'.join(b[i:i + 120] for i in range(0, len(b), 120))


def module(app):
    path = root / app / 'apps-script' / 'Code.gs'
    code = path.read_text(encoding='utf-8')
    if app == 'auditoria':
        # enlaces: el del aviso a los administradores abre Gestión de Auditoría dentro de la suite; los del formulario,
        # la dirección de AUDIT_FORM_URL (server.gs) o, si está vacía, la propia suite
        n = code.count("ScriptApp.getService().getUrl() + '?k=' + adminKey_()")
        code = code.replace("ScriptApp.getService().getUrl() + '?k=' + adminKey_()", "hubUrl_() + '?app=auditoria&k=' + adminKey_()")
        assert n == 2, 'auditoria: enlaces de administrador inesperados (%d)' % n
        assert code.count('ScriptApp.getService().getUrl()') == 1, 'auditoria: dirección de la app inesperada'
        code = code.replace('ScriptApp.getService().getUrl()', 'auditUrl_()')
    names = [n for n in re.findall(r'^function ([A-Za-z]\w*)\s*\(', code, re.M) if not n.endswith('_') and n not in SKIP]
    body = '\n'.join(('  ' + l) if l.strip() else '' for l in code.splitlines())
    out = ('\n\n/* ======================================================================================================\n'
           ' * %s · servidor (de %s)\n'
           ' * ====================================================================================================== */\n'
           'const APP_%s = (function () {\n%s\n\n  return {%s};\n})();\n') % (
        NAMES[app], path.relative_to(root), app, body, ', '.join('%s: %s' % (n, n) for n in names))
    return out, names


# ---------- Code.gs ----------
code = ('// Archivo generado por suite/apps-script/build.py: no lo edites a mano (el enrutador está en suite/server.gs).\n'
        + (suite / 'server.gs').read_text(encoding='utf-8'))
for app in APPS:
    part, names = module(app)
    code += part
    print('%-14s servidor: %s' % (app, ', '.join(names)))
(here / 'Code.gs').write_text(code, encoding='utf-8')

# ---------- Index.html ----------
versions, pkgs = {}, []
# Francés y alemán en las apps: en la copia empaquetada, su función de textos pasa el texto inglés por __suiteT
# (lo pone el portal: diccionario + traducción automática). Las apps independientes no cambian.
I18N_PATCH = [
    ("const L = (es,en) => EN()?en:es;", "const L = (es,en) => EN() ? (window.__suiteT ? __suiteT(en) : en) : es;"),
    ("const LG = (es, en) => EN() ? en : es;", "const LG = (es, en) => EN() ? (window.__suiteT ? __suiteT(en) : en) : es;"),
    ("const L = (es, en) => ui.lang === 'en' ? en : es;", "const L = (es, en) => ui.lang === 'en' ? (window.__suiteT ? __suiteT(en) : en) : es;"),
    ("el.textContent = EN() ? el.dataset.en : el.dataset.es;", "el.textContent = EN() ? (window.__suiteT ? __suiteT(el.dataset.en) : el.dataset.en) : el.dataset.es;"),
]
def i18n_patch(pid, txt):
    n = 0
    for a, b in I18N_PATCH:
        if a in txt:
            txt = txt.replace(a, b); n += 1
    # desde 2026-11-20 las apps ya traen el francés y el alemán (su función de textos usa __suiteT): nada que parchear
    if pid != 'form' and '__suiteT' not in txt:
        assert n, pid + ': no se ha encontrado su función de textos (L / LG) para el francés y el alemán'
    return txt

# gancho para que el portal cambie el idioma de la app y la vuelva a pintar (su código va encerrado en una función)
HOOK = ("\ntry{ window.__suiteHook = {lang: l => { try{ if (ui && 'lang' in ui && ui.lang !== l){ ui.lang = l; try{ saveUi(); }catch(e){} } }catch(e){} render();"
        " try{ if (typeof applyLang === 'function') applyLang(); }catch(e){} },"
        " render: () => { render(); try{ if (typeof applyLang === 'function') applyLang(); }catch(e){} }}; }catch(e){}\n")
def add_hook(txt):
    scripts = list(re.finditer(r'<script>\n(.*?)</script>', txt, re.S))
    m = max(scripts, key=lambda m: len(m.group(1)))
    code = m.group(1).rstrip()
    code = code[:-len('})();')] + HOOK + '})();' if code.endswith('})();') else code + HOOK
    return txt[:m.start(1)] + code + '\n' + txt[m.end(1):]

# apps que guardan en el almacén en la nube (suite/store): se les añade su cliente (cloud.js) antes del código de la app
CLOUD_APPS = ['intereses', 'escalacion', 'modelocaja', 'calendario', 'graficos', 'consolidacion', 'flujoscaja', 'reportecierre', 'interpretacion']
CLOUD_JS = (suite / 'store' / 'cloud.js').read_text(encoding='utf-8')
def add_cloud(txt):
    scripts = list(re.finditer(r'<script>\n(.*?)</script>', txt, re.S))
    m = max(scripts, key=lambda m: len(m.group(1)))
    return txt[:m.start()] + '<script>\n' + CLOUD_JS + '\n</script>\n' + txt[m.start():]

def pack(pid, path):
    txt = i18n_patch(pid, path.read_text(encoding='utf-8'))
    if pid in CLOUD_APPS:
        txt = add_cloud(txt)
    raw = (add_hook(txt) if pid != 'form' else txt).encode('utf-8')
    gz = gzip.compress(raw, 9, mtime=0)
    pkgs.append('<script type="text/plain" id="pkg-%s">\n%s\n</script>' % (pid, b64lines(gz)))
    return len(raw), len(gz)

for app in APPS:
    src = root / app / 'index.html'
    v = re.search(r"const APP_VERSION\s*=\s*'([^']+)'", src.read_text(encoding='utf-8'))
    versions[app] = v.group(1) if v else ''
    a, b = pack(app, src)
    print('%-14s v%-8s %7d → %6d bytes' % (app, versions[app], a, b))
a, b = pack('form', root / 'auditoria' / 'form.html')
print('%-14s %9s %7d → %6d bytes' % ('formulario', '', a, b))

hub_src = suite / 'index.html'
s = hub_src.read_text(encoding='utf-8')
s2 = re.sub(r'const VERSIONS = \{.*?\};', 'const VERSIONS = ' + json.dumps(versions) + ';', s, count=1)
# francés y alemán del portal (suite/i18n/hub.py), en una sola línea: const TR = {"texto en español": ["fr", "de"], …};
import runpy
TRD = {k: list(v) for k, v in runpy.run_path(str(suite / 'i18n' / 'hub.py'))['T'].items()}
s2 = re.sub(r'const TR = \{.*?\};\n', lambda m: 'const TR = ' + json.dumps(TRD, ensure_ascii=False) + ';\n', s2, count=1)
if s2 != s:
    hub_src.write_text(s2, encoding='utf-8')   # versiones también en el portal fuente (vista previa local)
s = s2
scripts = list(re.finditer(r'<script>\n(.*?)</script>', s, re.S))
main = max(scripts, key=lambda m: len(m.group(1)))   # el script del portal (el más largo)
# el portal también lleva el cliente del almacén (menú de archivos de la nube en los iconos)
loader = ('<script type="text/plain" id="app-code">\n' + b64lines((CLOUD_JS + '\n' + main.group(1)).encode('utf-8')) + '\n</script>\n<script>\n'
          '// código del portal en base64: se descodifica (UTF-8) y se ejecuta como script\n'
          '(function(){ var t = document.getElementById("app-code").textContent.replace(/\\s+/g, ""), b = atob(t), u = new Uint8Array(b.length);\n'
          '  for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);\n'
          '  var s = document.createElement("script"); s.textContent = new TextDecoder("utf-8").decode(u); document.body.appendChild(s); })();\n'
          '</script>')
# las apps empaquetadas van antes del portal, para que ya estén cuando se ejecute su código
out = s[:main.start()] + '<!-- apps empaquetadas (gzip + base64) -->\n' + '\n'.join(pkgs) + '\n' + loader + s[main.end():]
out = out.replace('<!doctype html>', '<!doctype html>\n<!-- Archivo generado por suite/apps-script/build.py: no lo edites a mano (el portal está en suite/index.html) -->', 1)
(here / 'Index.html').write_text(out, encoding='utf-8')
print('Code.gs    %8d bytes' % (here / 'Code.gs').stat().st_size)
print('Index.html %8d bytes' % (here / 'Index.html').stat().st_size)
