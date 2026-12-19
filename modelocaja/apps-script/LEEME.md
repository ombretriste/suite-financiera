# Modelo de caja en Google Apps Script

Esta carpeta tiene lo necesario para usar la app como **aplicación web de Google**. Es la misma app que `../index.html`; dentro de Apps Script detecta que está en Google y:

- **Guardar / Guardar como… / Abrir** trabajan con **Google Drive** (carpeta «Modelo de caja», Mi unidad o Compartido conmigo). Si otra persona ha guardado el mismo modelo después de que lo abrieras, avisa antes de sobrescribir; los archivos compartidos solo para ver se abren en «solo lectura».
- **Exportar a Excel** y las plantillas se guardan en esa carpeta de Drive.
- En **Facturación**, «Crear borrador en Gmail» deja el correo de solicitud en Borradores y «Enviar ahora» lo envía desde tu Gmail (pide permiso de Gmail la primera vez).
- Cada escalación puede tener una **carpeta de lecturas de Eurostat** en Drive: al abrir la app se cargan solas las nuevas.
- Con el **almacén en la nube** de la Suite Financiera (`STORE_URL` en `Code.gs`), guarda solo, comparte y guarda versiones. Para que funcione, el almacén (`suite/store`) debe conocer la app `modelocaja`: vuelve a pegar su `Code.gs` y publica una versión nueva.

## Archivos

| Archivo | Qué es |
|---|---|
| `Code.gs` | Servidor: sirve la página y guarda/lee en Drive |
| `Index.html` | La app completa, generada con `build.py` a partir de `../index.html` (el código va en base64 para que Google no lo altere) |
| `build.py` | Regenera `Index.html` después de cambiar `../index.html`: `python3 build.py` |
| `appsscript.json` | Manifiesto: aplicación web que se ejecuta con la cuenta de quien la usa |

## Cómo montarlo (una vez)

1. <https://script.google.com> → **Nuevo proyecto**, por ejemplo «Modelo de caja».
2. **Code.gs**: pega el contenido de `Code.gs`.
3. **Index.html**: **+** → **HTML** → nómbralo `Index` → pega `Index.html`.
4. **Manifiesto**: ⚙️ Configuración del proyecto → «Mostrar el archivo de manifiesto appsscript.json» → pega `appsscript.json`.
5. **Implementar → Nueva implementación** → **Aplicación web** → «Ejecutar como: Usuario que accede a la aplicación web», «Quién tiene acceso: Solo yo» (o tu organización) → **Implementar** y autoriza los permisos.

Para actualizar: `python3 build.py`, sustituye `Index.html` en el editor y **Gestionar implementaciones → Editar → Nueva versión**.

## Dentro de la Suite Financiera

La app también va empaquetada en la suite (`suite/apps-script/build.py`); ahí no hace falta este proyecto aparte.

## Novedades

- 1.11.0: Análisis fase 2: subtotales plegables en filas y columnas, doble clic en una celda para ver el detalle (con exportación a Excel), colores por umbral (reglas por valor) y «✨ Pedir a la IA» en varios pasos (plan, preguntas, construcción y comprobación), con varias piezas y destino Panel / pestaña / pestaña nueva con comentario, «Deshacer» del conjunto y «Pensar más» (la IA razona con más profundidad).
- 1.10.0: Análisis más completo: filtros en los campos de filas y columnas (elementos, etiqueta, valor), periodos (agrupar por mes, trimestre, año o acumulado del año; rangos de meses), «Mostrar como» por valor (% de fila/columna, diferencia y % con el anterior, frente al año anterior, acumulado, ranking), «Comparar periodos» y campos calculados.
- 1.9.0: comentarios con IA en el Panel: «✨ Generar comentarios» (según el periodo) y «Pautas…» para guiarlos; al repetir solo se sustituye lo que puso la IA (si lo editaste, pregunta antes); al cancelar la elección de proveedor no sale alerta.
- 1.8.1: el módulo común de IA admite archivos adjuntos (solo Gemini los recibe).
- 1.8.0: orden (etiqueta/valor), top N con fila «Resto» y barra «✨ Pedir a la IA» en la pestaña Análisis.
