# Cuadros y Gráficos en Google Apps Script

Esta carpeta tiene todo lo necesario para usar la app como **aplicación web de Google** desde Chrome. Es la misma app que `../index.html`; dentro de Apps Script detecta que está en Google y cambia tres cosas:

- **Guardar / Guardar como… / Abrir** trabajan con **Google Drive**, con un navegador de carpetas (carpeta de la aplicación «Cuadros y Gráficos», Mi unidad o Compartido conmigo). Si otra persona ha guardado el mismo informe después de que lo abrieras, la app avisa antes de sobrescribirlo.
- **Exportar a Excel, PowerPoint y PNG** guarda los archivos en esa misma carpeta de Drive.
- **Hojas de cálculo (Sheets)** y **Presentaciones (Slides)** se crean directamente en Drive ya convertidas al formato de Google (la app genera el .xlsx / .pptx y Drive lo convierte al subirlo).

## Archivos

| Archivo | Qué es |
|---|---|
| `Code.gs` | Servidor: sirve la página, guarda/lee en Drive y convierte las exportaciones a Sheets y Slides |
| `Index.html` | La app completa, generada con `build.py` a partir de `../index.html` (el código va en base64 para que Google no lo altere) |
| `build.py` | Regenera `Index.html` después de cambiar `../index.html`: `python3 build.py` |
| `appsscript.json` | Manifiesto: aplicación web que se ejecuta con tu cuenta y solo para ti |

## Cómo montarlo (una vez)

1. Entra en <https://script.google.com> → **Nuevo proyecto**. Ponle nombre, por ejemplo «Cuadros y Gráficos».
2. **Code.gs**: borra lo que trae y pega el contenido de `Code.gs`.
3. **Index.html**: botón **+** junto a «Archivos» → **HTML** → nómbralo exactamente `Index` → pega el contenido de `Index.html`.
4. **Manifiesto**: ⚙️ Configuración del proyecto → marca «Mostrar el archivo de manifiesto appsscript.json en el editor» → vuelve al editor, abre `appsscript.json` y pega el contenido de este `appsscript.json`.
5. Guarda (💾).
6. **Implementar → Nueva implementación** → tipo **Aplicación web** → «Ejecutar como: Usuario que accede a la aplicación web», «Quién tiene acceso: Solo yo» → **Implementar**.
7. Autoriza los permisos que pide (Google Drive y conexión a un servicio externo, que es la propia API de Drive para convertir a Sheets y Slides). Si sale «Google no ha verificado esta aplicación», pulsa *Configuración avanzada → Ir a … (no seguro)*: es tu propio script.
8. Copia la **URL de la aplicación web** (termina en `/exec`) y guárdala en marcadores de Chrome.

## Actualizarlo cuando cambie la app

1. Regenera `Index.html` (`python3 build.py`) y sustituye el contenido de `Index.html` en el editor por el nuevo.
2. **Implementar → Gestionar implementaciones → ✏️ Editar → Versión: Nueva versión → Implementar**. La URL `/exec` no cambia.

## Compartirlo con el equipo

En el paso 6 elige «Quién tiene acceso: Cualquier usuario de *tu organización*». Con «Ejecutar como: usuario que accede», cada persona guarda en **su** Drive. Para trabajar sobre los mismos informes, comparte la carpeta «Cuadros y Gráficos» o pon su ID en `FOLDER_ID` al principio de `Code.gs` (por ejemplo, una carpeta de una Unidad compartida) y publica una nueva versión.

## Notas

- Los datos también se guardan en el navegador mientras trabajas; «Guardar» los sube a Drive.
- Los .json guardados con la versión local se abren desde «Abrir de Drive → Subir desde el ordenador…».
- «Copiar imagen» de un gráfico puede estar bloqueado por el navegador dentro de Apps Script: en ese caso la app enseña la imagen para copiarla con el botón derecho o descargarla.
- En el Excel los gráficos son gráficos nativos (se pueden editar y siguen los datos de la hoja «Datos gráficos»). En PowerPoint / Slides los cuadros son tablas editables y los gráficos van como imagen de alta resolución, con el mismo aspecto que en la app.

## Idiomas: español, inglés, francés y alemán

El botón de idioma de la barra abre un menú con los cuatro idiomas. La app está escrita en español e inglés; en
**francés o alemán** trabaja en inglés y cada texto se traduce automáticamente con Google (`translateTexts` en
`Code.gs`, con `LanguageApp`) la primera vez que aparece. Las traducciones se guardan en la carpeta de la app
(«Traducciones fr.json» / «Traducciones de.json») y en el navegador, así que después salen al momento. Al actualizar
`Code.gs`, Google pedirá autorizar el permiso de traducción. Las exportaciones y los correos siguen en español o inglés.
En la versión local (sin Google) el francés y el alemán se ven en inglés.


## Almacén en la nube

Al principio de `Code.gs`, `STORE_URL` lleva la dirección del almacén de la Suite Financiera (`../../suite/store`, ver su LEEME). Con ella:
- al abrir la app pregunta qué archivo abrir (los tuyos o los compartidos contigo), en forma de iconos;
- se guarda sola y conserva versiones de los últimos 10 días;
- la **✕** junto al nombre cierra el archivo y **Compartir** da acceso de lectura o edición, con aviso por correo.

Si `STORE_URL` está vacía, todo sigue con Google Drive como se describe aquí. La versión HTML local no cambia.

## Novedades

- 1.18.1: módulo común de IA actualizado (opción «pensar más» para Gemini); sin cambios visibles.
- 1.18.0: comentarios con IA (resumen abajo).
- Comentarios con IA (módulo común `suite/ai`, el mismo que en las demás apps de la Suite): **✨ IA** en cada cuadro (de 2 a 6 comentarios con letra sobre las casillas más relevantes y un resumen en el texto de abajo) y en cada gráfico (un texto con los mensajes clave, a la derecha o abajo según su ancho); **✨ Comentar la pestaña con IA** recorre todos los cuadros y gráficos de la pestaña, con progreso y resumen de errores al final; **Pautas…** guarda con el informe las indicaciones para la IA (y admite unas «solo esta vez»). Al repetir solo se sustituye lo que puso la IA (marcado con ✨); si lo has editado, pregunta antes. Un solo paso de deshacer. La IA se configura en ⋯ › Configurar IA… (en la Suite, en su menú); en Apps Script usa la propiedad del script `GEMINI_API_KEY` o la clave propia de cada usuario. En local, `?aimock` da respuestas de ejemplo con los datos reales.
