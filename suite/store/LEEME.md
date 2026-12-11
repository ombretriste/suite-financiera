# Suite Financiera · Almacén en la nube

Proyecto de Apps Script aparte (`Code.gs` + `Index.html`) donde las apps guardan sus archivos en vez de en el Drive de cada usuario. Lo usan **Modelo contable, Escalación de Pagos, Intereses de Demora, Calendario de Auditoría y Cuadros y Gráficos**, en la suite y en sus versiones independientes de Apps Script. **Gestión de Auditoría sigue con Drive**: el formulario de los responsables escribe directamente en el archivo de la auditoría en Drive, y en el almacén no podría.

## Cómo funciona

- **Una persona lo implementa** («Ejecutar como: yo»). Los archivos se guardan en la carpeta **«Suite Financiera · Almacén»** de su Drive (o en la carpeta que pongas en `STORE_FOLDER_ID`, por ejemplo de una unidad compartida). Esa persona puede ver la carpeta en su Drive y ocupa su espacio.
- **Los permisos los decide el almacén, no Drive.** Cada archivo tiene:
  - un **propietario**: quien lo crea, que puede compartirlo, cambiar permisos, hacer propietario a otra persona o eliminarlo;
  - **editores**, que pueden verlo y modificarlo;
  - **lectores**, que solo pueden verlo.

  Cada usuario solo ve sus archivos y los que le han compartido. En cada llamada el almacén mira quién está conectado (`Session.getActiveUser()`), así que hace falta que todos entren con cuentas de la organización.
- **Guardado automático**: la app guarda unos segundos después de cada cambio. Si otra persona ha guardado mientras tanto, pregunta qué hacer: cargar su versión, sobrescribirla o guardar la tuya como copia. Mientras alguien más edita el archivo, se ve «Ana también lo está editando».
- **Versiones de los últimos 10 días** (`KEEP_DAYS`): una por sesión de trabajo y, como mucho, una cada 30 minutos mientras se edita (`SNAP_MIN`). Se ven, se recuperan y se descargan en el menú ⋯ › *Versiones anteriores…*.
- **Compartir** (botón de la barra): el propietario añade correos como lector o editor. Si se marca *Avisar por correo*, la app envía un correo **desde la cuenta de quien comparte** con un botón que abre ese archivo directamente (`…/exec?doc=…` o, en la suite, `…/exec?app=intereses&doc=…`).
- **Abrir**: al entrar, la app pregunta qué archivo abrir:
  - *Mis archivos* o *Compartidos conmigo*;
  - *Nuevo*;
  - *Abrir archivo JSON…* desde el ordenador o *Importar de Google Drive…*, que lo suben a la nube como archivo nuevo.

  Los archivos salen como iconos con el nombre y la fecha. El archivo abierto se mantiene: al volver del inicio de la suite sigue igual, y al entrar otro día se reabre el último que estaba abierto. La **✕** junto al nombre, en la barra, cierra el archivo: termina de guardarlo y vuelve a mostrar los archivos.
  El nombre del archivo es el nombre del cálculo: se ve en la barra y en la pestaña, y si lo cambias se renombra. *Descargar una copia (.json)* sigue disponible.
- Las apps hablan con el almacén a través de una ventana invisible (`Index.html`) y `postMessage`. Solo atiende a páginas de Apps Script (`…-script.googleusercontent.com`). No hace falta conectarse a webs externas.

## Montarlo (una vez)

1. <https://script.google.com> → **Nuevo proyecto** → nómbralo «Suite Financiera · Almacén».
2. Pega `Code.gs`, añade un archivo HTML llamado `Index` con `Index.html` y, en ⚙️ Configuración, muestra y pega `appsscript.json`.
3. **Implementar → Nueva implementación → Aplicación web**:
   - «Ejecutar como: **Yo**»;
   - «Quién tiene acceso: **Cualquier usuario de [tu organización]**».

   Autoriza los permisos (Drive) y copia la dirección `…/exec`.
4. Pega esa dirección en:
   - **la suite**: `SUITE_STORE_URL`, al principio de `suite/server.gs` (y vuelve a generar con `suite/apps-script/build.py`), o directamente en el `Code.gs` ya pegado en el editor;
   - **Intereses de Demora independiente**: `STORE_URL`, al principio de `intereses/apps-script/Code.gs`.
5. Actualiza la suite y la app (nueva versión de su implementación). La primera vez que alguien comparta, Apps Script le pedirá permiso para enviar correo.

Si la dirección está vacía, o el almacén no responde, la app avisa y sigue guardando en Google Drive como antes. Las versiones HTML locales (sin Apps Script) no cambian: abrir y guardar archivo.

## Probarlo sin Google

En el navegador, abre la versión de Apps Script de la app con `?cloudmock` (por ejemplo `intereses/apps-script/Index.html?cloudmock` servida en local). El almacén se simula en el navegador. Para hacer de otra persona, cambia `localStorage['suitecloud-mock-user']`.
