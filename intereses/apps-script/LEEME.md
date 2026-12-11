# Intereses de Demora en Google Apps Script

Esta carpeta tiene todo lo necesario para usar la app como **aplicación web de Google** desde Chrome. Es la misma app que `../index.html`; dentro de Apps Script detecta que está en Google y cambia esto:

- **Guardar / Guardar como… / Abrir** trabajan con **Google Drive**, con un navegador de carpetas (carpeta de la aplicación «Intereses de Demora», Mi unidad o Compartido conmigo). Si otra persona ha guardado el mismo cálculo después de que lo abrieras, la app avisa antes de sobrescribirlo.
- **Almacén en la nube** (desde la versión 1.12.0): si pegas en `STORE_URL`, al principio de `Code.gs`, la dirección del almacén de la Suite Financiera (`../../suite/store`, ver su LEEME), los cálculos dejan de ir a Drive:
  - al abrir la app pregunta qué cálculo abrir (los tuyos o los compartidos contigo);
  - se guarda solo, con versiones de los últimos 10 días;
  - el botón **Compartir** da acceso de lectura o edición a otras personas y las avisa por correo.

  Sin dirección, todo sigue como se describe aquí con Drive.
- **Exportar a Excel** guarda el archivo en esa misma carpeta de Drive, y **Hojas de cálculo (Sheets)** lo crea ya convertido al formato de Google.
- **Traer los tipos del BCE**: los pide el navegador al portal de datos del BCE; si no puede, los descarga `Code.gs`.

## Archivos

| Archivo | Qué es |
|---|---|
| `Code.gs` | Servidor: sirve la página, guarda/lee en Drive, convierte a Sheets y descarga los tipos del BCE |
| `Index.html` | La app completa, generada con `build.py` a partir de `../index.html` (el código va en base64 para que Google no lo altere) |
| `build.py` | Regenera `Index.html` después de cambiar `../index.html`: `python3 build.py` |
| `appsscript.json` | Manifiesto: aplicación web que se ejecuta con tu cuenta y solo para ti |

## Cómo montarlo (una vez)

1. Entra en <https://script.google.com> → **Nuevo proyecto**. Ponle nombre, por ejemplo «Intereses de Demora».
2. **Code.gs**: borra lo que trae y pega el contenido de `Code.gs`.
3. **Index.html**: botón **+** junto a «Archivos» → **HTML** → nómbralo exactamente `Index` → pega el contenido de `Index.html`.
4. **Manifiesto**: ⚙️ Configuración del proyecto → marca «Mostrar el archivo de manifiesto appsscript.json en el editor» → vuelve al editor, abre `appsscript.json` y pega el contenido de este `appsscript.json`.
5. Guarda (💾).
6. **Implementar → Nueva implementación** → tipo **Aplicación web** → «Ejecutar como: Usuario que accede a la aplicación web», «Quién tiene acceso: Solo yo» → **Implementar**.
7. Autoriza los permisos que pide (Google Drive y conexión a un servicio externo: la API de Drive para convertir a Sheets y el portal de datos del BCE). Si sale «Google no ha verificado esta aplicación», pulsa *Configuración avanzada → Ir a … (no seguro)*: es tu propio script.
8. Copia la **URL de la aplicación web** (termina en `/exec`) y guárdala en marcadores de Chrome.

## Actualizarlo cuando cambie la app

1. Regenera `Index.html` (`python3 build.py`) y sustituye el contenido de `Index.html` en el editor por el nuevo.
2. **Implementar → Gestionar implementaciones → ✏️ Editar → Versión: Nueva versión → Implementar**. La URL `/exec` no cambia.

## Compartirlo con el equipo

En el paso 6 elige «Quién tiene acceso: Cualquier usuario de *tu organización*». Con «Ejecutar como: usuario que accede», cada persona guarda en **su** Drive. Para trabajar sobre los mismos cálculos, comparte la carpeta «Intereses de Demora» o pon su ID en `FOLDER_ID` al principio de `Code.gs` (por ejemplo, una carpeta de una Unidad compartida) y publica una nueva versión.

## Notas

- Los datos también se guardan en el navegador mientras trabajas; «Guardar» los sube a Drive.
- Los .json guardados con la versión local se abren desde «Abrir de Drive → Subir desde el ordenador…».
- **Archivos compartidos solo para ver**: quien abre un cálculo en el que solo es lector lo ve marcado como «solo lectura». Puede trabajar con él, pero «Guardar» le lleva a «Guardar como…» para crear su propia copia: el original no se puede sobrescribir. Esto depende de «Ejecutar como: Usuario que accede a la aplicación web»; con «Ejecutar como: Yo», todo se guardaría con tu cuenta y cualquiera que abra la app podría sobrescribir tus archivos.

## Idiomas: español, inglés, francés y alemán

El botón de idioma de la barra abre un menú con los cuatro idiomas. La app está escrita en español e inglés; en
**francés o alemán** trabaja en inglés y cada texto se traduce automáticamente con Google (`translateTexts` en
`Code.gs`, con `LanguageApp`) la primera vez que aparece. Las traducciones se guardan en la carpeta de la app
(«Traducciones fr.json» / «Traducciones de.json») y en el navegador, así que después salen al momento. Al actualizar
`Code.gs`, Google pedirá autorizar el permiso de traducción. Las exportaciones y los correos siguen en español o inglés.
En la versión local (sin Google) el francés y el alemán se ven en inglés.
