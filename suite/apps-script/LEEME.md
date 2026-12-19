# Suite Financiera en Google Apps Script

Un **único proyecto de Apps Script con dos archivos**, `Code.gs` e `Index.html`, que contiene el portal de inicio y las seis herramientas tal y como funcionan por separado:

Accounting model (consolidación) · Escalación de Pagos · Intereses de Demora · Calendario de Auditoría · Gestión de Auditoría (+ formulario de responsables) · Cuadros y Gráficos

- **El portal** muestra un icono por app. Tiene tres vistas (**Escritorio**, donde colocas los iconos arrastrándolos; **Mosaico**; **Lista**, ordenables arrastrando), **imagen de fondo** propia (*Personalizar › Subir…* o arrastrando una imagen a la pantalla), fondos predefinidos o color sólido, oscurecer y desenfocar, tamaño y estilo de iconos, buscador (tecla `/`), logo, nombre del espacio y ES/EN. Se guarda **en la cuenta de cada usuario** (la imagen y el logo, en la carpeta *Suite Financiera* de su Drive).
- **Carpetas** en el escritorio y en el mosaico: botón derecho sobre el escritorio › *Nueva carpeta* (el nombre se escribe al crearla y se cambia pulsando el título al abrirla). Las apps se meten arrastrándolas encima de la carpeta o con botón derecho › *Mover a carpeta*; dentro, la ✕ de cada app la saca y *Eliminar carpeta* devuelve sus apps al escritorio.
- **Logo de la empresa** (*Personalizar › Identidad*): se ve también en la barra de todas las apps, salvo en las que tengan su propio logo o en las que se quite con su menú ⋯ › *Quitar el logo de la suite en esta app*.
- **El fondo del portal también en las apps** (*Personalizar › Fondo también en las apps*, con su intensidad): la imagen o el degradado queda detrás de cada app, velado con su color de fondo para que todo se lea, y su barra y cabecera se vuelven translúcidas.
- **Widgets** (*Personalizar › Widgets*): **Reloj**, **Cotizaciones** y **Tareas**. Cada uno se activa o desactiva, se **mueve arrastrándolo** por la pantalla (en el escritorio y en el mosaico) y se **agranda o reduce** con su esquina inferior derecha (o con su control de tamaño); sus ajustes se despliegan con la flecha de su nombre; *Recolocar los widgets* los devuelve a su sitio.
  - *Cotizaciones*: hasta 6 símbolos de Yahoo (AIR.PA) o de Google (EPA:AIR). Por defecto solo el importe y la variación del día; se pueden añadir símbolo y bolsa, mercado abierto/cerrado, gráfico del día, rango del día, apertura, cierre anterior, volumen y rango de 52 semanas. Se piden desde el servidor (`hubQuotes`) cada 5 minutos: primero a Yahoo Finance y, si la organización no deja a Apps Script conectarse a webs externas, con **GOOGLEFINANCE** (hoja «Suite Financiera · cotizaciones» en la carpeta de la suite; el gráfico del día se forma con las consultas).
  - *Tareas*: con **+ Añadir tarea** (debajo de la última) se abre el cuadro de texto y fecha (por defecto hoy), que se cierra al añadirla; se agrupan en Atrasadas, Hoy, Mañana, Esta semana, Más adelante y Sin fecha; se marcan como hechas, se editan pulsando su texto (también la fecha) y se borran. Se guardan en la cuenta de cada usuario (`hubSaveTasks`).
- **Idiomas: español, inglés, francés y alemán** (botón ES/EN/FR/DE de la barra). El portal está traducido a mano (`../i18n/hub.py`). Las apps están en español e inglés (Escalación de Pagos tiene inglés desde su versión 1.19.0); en francés o alemán trabajan en inglés y cada texto se traduce automáticamente con Google (`LanguageApp`) la primera vez, y se guarda en *Suite Financiera / Traducciones fr.json* (o *de.json*) del Drive de cada usuario. Las exportaciones y correos de las apps siguen en español o inglés.
- **Las apps van dentro de `Index.html`** (comprimidas) y se abren en una ventana interior, **sin cambiar de página**. El botón ⋮⋮⋮ de su barra azul lleva a las demás apps y a **Inicio**. Al volver al inicio la app sigue abierta tal como estaba. Con clic derecho › *Abrir en una pestaña nueva* (o Ctrl/⌘ + clic) se abre sola en otra pestaña (`…/exec?app=<id>`).
- **Los datos no cambian de sitio**: cada app sigue usando su carpeta de Drive de siempre. Los modelos guardados con las versiones independientes se abren igual desde aquí, y al revés. (Lo guardado solo en el navegador —preferencias de cada app, logo— no pasa: es de otra dirección web).

- **Almacén en la nube** (`../store`, ver su LEEME): con su dirección en `SUITE_STORE_URL` (al principio de `../server.gs`), todas las apps salvo Gestión de Auditoría guardan solas en la nube, preguntan qué archivo abrir, comparten con lectores o editores con aviso por correo y guardan versiones de 10 días. Gestión de Auditoría sigue con Drive (su formulario de responsables escribe en el archivo de Drive). Sin dirección, todo sigue con Drive.
- **Análisis fase 2 (Suite 2.38.0)**: subtotales plegables, doble clic en una celda para ver el detalle (exportable a Excel), colores por umbral y «✨ Pedir a la IA» en varios pasos (plan, preguntas, construcción y comprobación; varias piezas con destino Panel, pestaña o pestaña nueva con comentario; deshacer el conjunto; «Pensar más») en Modelo contable (4.45.0), Escalación (1.32.0), Modelo de caja (1.11.0), Reporte cierre (1.7.0) y Flujos de caja (1.4.0). El módulo de IA admite «pensar más» (Gemini) también en Modelo interpretación (2.0.1) y Cuadros y Gráficos (1.18.1).
- **Análisis más completo (Suite 2.37.0)**: en Modelo contable (4.44.0), Escalación (1.31.0), Modelo de caja (1.10.0), Reporte cierre (1.6.0) y Flujos de caja (1.3.0): filtros en los campos de filas y columnas (elementos, etiqueta, valor), periodos (mes, trimestre, año, acumulado del año, rangos de meses), «Mostrar como» por valor (% fila/columna, diferencia y % con el anterior, frente al año anterior, acumulado, ranking), «Comparar periodos» y campos calculados.
- **Modelo interpretación 2.0 (Suite 2.36.0)**: vista del archivo con su formato real y marcas sobre la hoja, clic en una celda para corregirla, «Probar» con un documento terminado, IA con confianza, porqué, totales, validaciones y preguntas, banco de correcciones, PDF a la IA y vista PDF/Word. Modelo contable (4.43.0) añade «Vista previa» del adjunto en la solicitud de contabilización.
- **Comentarios con IA (Suite 2.35.0)**: el Panel de Escalación de Pagos (1.30.0) y de Modelo de caja (1.9.0) tienen «✨ Generar comentarios» y «Pautas…», y Cuadros y Gráficos (1.18.0) tiene «✨ IA» en cada cuadro, gráfico y pestaña, «Pautas…» y «Configurar IA…». Modelo contable, Reporte cierre y Flujos de caja ya no muestran alerta de error al cancelar la elección de proveedor de IA.

## Archivos

| Archivo | Qué es |
|---|---|
| `Code.gs` | Todo el servidor: el enrutador (de `../server.gs`) y el código de las seis apps, cada uno en su espacio de nombres (`APP_<id>`) para que no choquen funciones que se llaman igual. Las apps llaman a `hubCall(app, función, argumentos)` |
| `Index.html` | Todo el cliente: el portal (de `../index.html`) con las seis apps y el formulario de responsables empaquetados dentro |
| `appsscript.json` | Manifiesto (opción A: cada usuario con su cuenta) |
| `build.py` | Genera `Code.gs` e `Index.html`. No toca las apps: solo lee sus archivos |

`Code.gs` e `Index.html` son generados: los cambios se hacen en las apps, en `../index.html` (portal) o en `../server.gs` (enrutador), y luego `python3 build.py`.

## Cómo montarlo (una vez)

1. <https://script.google.com> → **Nuevo proyecto** → nómbralo «Suite Financiera».
2. **Code.gs**: borra lo que trae y pega `Code.gs`.
3. Botón **+** → **HTML** → nómbralo `Index` → pega `Index.html`.
4. ⚙️ Configuración del proyecto → marca «Mostrar el archivo de manifiesto appsscript.json» → pega `appsscript.json`.
5. Al principio de `Code.gs`, pega en `AUDIT_FORM_URL` la dirección `…/exec` de tu implementación independiente de Gestión de Auditoría (en su editor: **Implementar → Gestionar implementaciones**). Para no tener que repetirlo en cada actualización, ponla también en `../server.gs`.
6. Guarda (💾) → **Implementar → Nueva implementación → Aplicación web**: «Ejecutar como: **Usuario que accede a la aplicación web**», «Quién tiene acceso: **Solo yo**» o **Cualquier usuario de tu organización** → **Implementar** y autoriza los permisos (Drive, Gmail, Calendar, conexión externa para el BCE / Eurostat / Yahoo Finance, hojas de cálculo para GOOGLEFINANCE y traducción).
7. Abre la dirección `…/exec`: aparece el portal.

### Por qué el formulario de responsables va aparte (opción A)

La suite se ejecuta con la cuenta de cada persona (su Drive, su Gmail). El formulario de los responsables de Gestión de Auditoría tiene que ejecutarse con la cuenta del administrador, así que se queda en la implementación independiente de Gestión de Auditoría: los correos de petición llevan la dirección de `AUDIT_FORM_URL` y todo funciona como hasta ahora. La suite y la app independiente leen y guardan las mismas auditorías (carpeta «Gestión de Auditoría»).

*Opción B (por si algún día hace falta)*: «Ejecutar como: **Yo**», «Quién tiene acceso: **Cualquier usuario con cuenta de Google**» y `AUDIT_FORM_URL` vacío. Así la suite sirve también el formulario, pero todo se guarda en el Drive del propietario y el portal solo se abre con el enlace de administrador (ejecuta `enlaceAdministrador` en el editor; `nuevaClaveAdministrador` lo cambia).

## Actualizarla cuando cambie una app o el portal

1. En esta carpeta: `python3 build.py`.
2. En el editor, sustituye el contenido de `Code.gs` e `Index` (vuelve a poner `AUDIT_FORM_URL` si no está en `../server.gs`).
3. **Implementar → Gestionar implementaciones → ✏️ → Versión: Nueva versión → Implementar**. La dirección no cambia.

## Probarlo sin Google

`Index.html` también funciona fuera de Apps Script: sírvelo con un servidor local o ábrelo en Chrome. Las apps trabajan en modo local (guardan en archivos), igual que sus versiones independientes. *(La vista previa de archivos del panel de Claude no sirve: es una imagen estática y las apps no llegan a cargar).*
