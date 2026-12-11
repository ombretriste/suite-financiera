# Calendario de Auditoría en Google Apps Script

Esta carpeta tiene todo lo necesario para usar la app como **aplicación web de Google** desde Chrome. Es la misma app que `../index.html`; dentro de Apps Script detecta que está en Google y cambia cuatro cosas:

- **Guardar / Guardar como… / Abrir** trabajan con **Google Drive**, con un navegador de carpetas (carpeta de la aplicación «Calendario de Auditoría», Mi unidad o Compartido conmigo). Si otra persona ha guardado el mismo calendario después de que lo abrieras, la app avisa antes de sobrescribirlo.
- **Exportar a Excel** y la plantilla se guardan en esa misma carpeta de Drive.
- Las **reuniones** se crean (o actualizan) en tu **Google Calendar**: botón «Calendar» de cada reunión, o ⋯ › «Reuniones asignadas a Google Calendar». Los asistentes se añaden sin enviarles la invitación; puedes enviarla desde Google Calendar.
- El correo a un **responsable** (Configuración › Responsables) se deja como **borrador de Gmail** con sus entregables pendientes y reuniones.

## Archivos

| Archivo | Qué es |
|---|---|
| `Code.gs` | Servidor: sirve la página, guarda/lee en Drive, crea eventos de Calendar y borradores de Gmail |
| `Index.html` | La app completa, generada con `build.py` a partir de `../index.html` (el código va en base64 para que Google no lo altere) |
| `build.py` | Regenera `Index.html` después de cambiar `../index.html`: `python3 build.py` |
| `appsscript.json` | Manifiesto: aplicación web que se ejecuta con tu cuenta y solo para ti |

## Cómo montarlo (una vez)

1. Entra en <https://script.google.com> → **Nuevo proyecto**. Ponle nombre, por ejemplo «Calendario de Auditoría».
2. **Code.gs**: borra lo que trae y pega el contenido de `Code.gs`.
3. **Index.html**: botón **+** junto a «Archivos» → **HTML** → nómbralo exactamente `Index` → pega el contenido de `Index.html`.
4. **Manifiesto**: ⚙️ Configuración del proyecto → marca «Mostrar el archivo de manifiesto appsscript.json en el editor» → vuelve al editor, abre `appsscript.json` y pega el contenido de este `appsscript.json`.
5. Guarda (💾).
6. **Implementar → Nueva implementación** → tipo **Aplicación web** → «Ejecutar como: Usuario que accede a la aplicación web», «Quién tiene acceso: Solo yo» → **Implementar**.
7. Autoriza los permisos que pide (Drive, Calendar y Gmail). Si sale «Google no ha verificado esta aplicación», pulsa *Configuración avanzada → Ir a … (no seguro)*: es tu propio script.
8. Copia la **URL de la aplicación web** (termina en `/exec`) y guárdala en marcadores de Chrome.

## Actualizarlo cuando cambie la app

1. Regenera `Index.html` (`python3 build.py`) y sustituye el contenido de `Index.html` en el editor por el nuevo.
2. **Implementar → Gestionar implementaciones → ✏️ Editar → Versión: Nueva versión → Implementar**. La URL `/exec` no cambia.

## Compartirlo con el equipo

En el paso 6 elige «Quién tiene acceso: Cualquier usuario de *tu organización*». Con «Ejecutar como: usuario que accede», cada persona guarda en **su** Drive, crea las reuniones en **su** Calendar y los borradores en **su** Gmail. Para trabajar sobre el mismo calendario, comparte la carpeta «Calendario de Auditoría» o pon su ID en `FOLDER_ID` al principio de `Code.gs` (por ejemplo, una carpeta de una Unidad compartida) y publica una nueva versión.

## Notas

- Los datos también se guardan en el navegador mientras trabajas; «Guardar» los sube a Drive.
- Los .json guardados con la versión local se abren desde «Abrir de Drive → Subir desde el ordenador…».
- La importación del calendario de Excel (con colores, comentarios y ☀) y de listas de entregables funciona igual que en local.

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
