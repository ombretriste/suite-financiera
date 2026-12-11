# Gestión de Auditoría en Google Apps Script

Esta carpeta convierte la app en una **aplicación web de Google** con dos entradas:

| Quién | Qué ve | Cómo entra |
|---|---|---|
| **Administradores** (uno principal y los secundarios que elijas en *Equipo › Rol*) | La app completa | Enlace de administrador (`…/exec?k=<clave>`) |
| **Responsables** (a quienes se piden las peticiones) | Un **formulario sencillo** con solo sus peticiones: adjuntar archivos, comentar y marcar entrega parcial (%) o completa | Su enlace personal, que va en los correos de aviso y se puede copiar en *Equipo* |

La app se ejecuta con la cuenta del **administrador principal** (quien la implementa). Por eso:

- Los responsables **no necesitan acceso a Drive** ni entrar en la app: el formulario guarda sus archivos en `Gestión de Auditoría / Adjuntos / <auditoría> / <referencia>`.
- Cada vez que un responsable envía el formulario, los administradores reciben un **correo con el cambio** (comentario, archivos con enlace y estado), enviado desde la cuenta del administrador principal. En *Configuración › Avisos* se elige si lo reciben todos los administradores, solo el principal o nadie.
- Cuando un administrador guarda sus cambios en la app, los demás administradores reciben un **resumen de esos cambios** (se puede desactivar).
- Los avisos y recordatorios a los responsables salen también de esa cuenta, **en el idioma de cada persona** (*Equipo › Idioma*; por defecto el de *Configuración*).

Los administradores pueden **descargar** cada adjunto (botón ⬇ en la ficha), todos los de una petición o todos los de la auditoría en un **.zip**, y verlos en Drive.

## Archivos

| Archivo | Qué es |
|---|---|
| `Code.gs` | Servidor: páginas, accesos, Drive, formulario, correos y .zip |
| `Index.html` | La app de los administradores, generada desde `../index.html` |
| `Form.html` | El formulario de los responsables, generado desde `../form.html` |
| `build.py` | Regenera `Index.html` y `Form.html`: `python3 build.py` |
| `appsscript.json` | Manifiesto: se ejecuta como quien la implementa; acceso para cualquier usuario con cuenta de Google |

## Cómo montarlo (una vez, lo hace el administrador principal)

1. <https://script.google.com> → **Nuevo proyecto** → nómbralo «Gestión de Auditoría».
2. **Code.gs**: borra lo que trae y pega `Code.gs`.
3. Botón **+** → **HTML** → nómbralo `Index` → pega `Index.html`. Otra vez **+** → **HTML** → `Form` → pega `Form.html`.
4. ⚙️ Configuración del proyecto → marca «Mostrar el archivo de manifiesto appsscript.json» → pega `appsscript.json`.
5. *(Recomendado)* Crea una carpeta en Drive para las auditorías, compártela con los demás administradores (para que vean y descarguen los adjuntos) y pega su ID en `FOLDER_ID` al principio de `Code.gs`.
6. Guarda (💾). **Implementar → Nueva implementación → Aplicación web**: «Ejecutar como: **Yo**», «Quién tiene acceso: **Cualquier usuario con cuenta de Google**» (o *Cualquier usuario de tu organización* si todos los responsables son de la empresa) → **Implementar** y autoriza los permisos (Drive y Gmail).
7. En el editor, elige la función **`enlaceAdministrador`** y pulsa **Ejecutar**. En el registro aparece el **enlace de administrador**: guárdalo en marcadores y pásaselo solo a los demás administradores (también se copia desde *Configuración › Acceso*).
8. En la app: *Equipo* → marca tu rol como **Administrador principal** (y otros como Administrador), y **guarda la auditoría en Drive**. Los enlaces del formulario funcionan con la auditoría guardada en Drive.

Si el enlace de administrador llega a quien no debe, ejecuta `nuevaClaveAdministrador()`: el enlace anterior deja de funcionar y el registro muestra el nuevo.

## Actualizarlo cuando cambie la app

1. `python3 build.py` y sustituye en el editor el contenido de `Index` y `Form` (y `Code.gs` si ha cambiado).
2. **Implementar → Gestionar implementaciones → ✏️ → Versión: Nueva versión → Implementar**. Las direcciones no cambian.

## Notas

- Si guardas la auditoría con «Guardar como…» en otro archivo, los enlaces del formulario cambian: vuelve a enviar los avisos.
- «Nuevo ejercicio a partir de esta auditoría» crea enlaces nuevos para todos.
- La app mira cada 2 minutos si ha habido cambios (por ejemplo, entregas por el formulario) y, al guardar, combina tus cambios con los del equipo.
- Gmail permite unos 100 destinatarios al día en cuentas personales y 1.500 en Google Workspace.
- Archivos de más de ~40 MB: mejor subirlos a Drive y añadirlos como enlace.
- La versión local (`../index.html` abierta en Chrome) sirve para trabajar solo; el formulario, los avisos automáticos y los adjuntos en Drive son de la versión de Google.

## Idiomas: español, inglés, francés y alemán

El botón de idioma de la barra abre un menú con los cuatro idiomas. La app está escrita en español e inglés; en
**francés o alemán** trabaja en inglés y cada texto se traduce automáticamente con Google (`translateTexts` en
`Code.gs`, con `LanguageApp`) la primera vez que aparece. Las traducciones se guardan en la carpeta de la app
(«Traducciones fr.json» / «Traducciones de.json») y en el navegador, así que después salen al momento. Al actualizar
`Code.gs`, Google pedirá autorizar el permiso de traducción. Las exportaciones y los correos siguen en español o inglés.
En la versión local (sin Google) el francés y el alemán se ven en inglés.
