# Modelo interpretación

Aplicación web de Google Apps Script para crear modelos de interpretación reutilizables. `Index.html` se genera desde `../index.html` con `python3 interpretacion/apps-script/build.py`; no editarlo a mano.

Desde la 2.0 (módulo común `suite/interp/interp.js`): vista del archivo con su formato real (`SuiteInterp.render`), PDF con pdf.js 3.11.174 desde cdnjs (si no carga, texto), Word aproximado, menú de celda para corregir, «Probar» con el documento relleno y fórmulas calculadas, preguntas de la IA, confianza/porqué/validaciones y banco de correcciones (`interpBank`/`interpBankSave` en Code.gs: propiedades de usuario troceadas). En local, `?aimock` simula la IA.

## Novedades

- 2.0.1: módulo común de IA actualizado (opción «pensar más» para Gemini); sin cambios visibles.
- 2.0.0: vista con formato real y marcas sobre la hoja, clic en celda para corregir, «Probar con documento terminado», IA con confianza/porqué/totales/validaciones/preguntas, banco de correcciones, PDF a la IA y vista PDF/Word.
