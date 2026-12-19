# Accounting model en Google Apps Script

Esta carpeta tiene todo lo necesario para usar la app como **aplicación web de Google**. Es la misma app que `../index.html`. Cuando se abre dentro de Apps Script detecta que está en Google y cambia dos cosas:

- **Guardar / Guardar como… / Abrir…** trabajan con **Google Drive**:
  - Los programas se guardan como archivos `.json`.
  - **Guardar como…** (y el primer guardado) abre un navegador de carpetas: «Carpeta de la aplicación», «Mi unidad» o «Compartido conmigo». Ahí eliges la carpeta y el nombre.
  - **Guardar** sobrescribe después el mismo archivo, esté donde esté.
  - **Abrir…** navega por las mismas carpetas.
  - La carpeta de la aplicación es «Accounting model», que se crea sola, o la carpeta compartida que indiques en `FOLDER_ID`.
- Las **exportaciones** (Excel de la pestaña, Excel completo con una hoja por pestaña, Excel de asientos y PowerPoint) se guardan en esa misma carpeta de Drive. La app ofrece abrirlas al terminar.
- **Facturación** (si se marca en Estructura contractual → Cliente y contrato): «Crear borrador en Gmail» deja en tu Gmail un borrador con la solicitud de facturación del cobro. No se envía nada. La primera vez Google pide el permiso de Gmail. Si el cobro tiene archivos en su información (hitos…), se adjuntan al borrador; se guardan en la subcarpeta «Adjuntos» de la carpeta de la aplicación.
- **Informe de costes reportados** (Datos reales → Desviación → «Informe de costes y correo…»): genera la presentación y el Excel y los **envía directamente** o los deja en un **borrador de Gmail** con los dos adjuntos. Usa el permiso de Gmail (el mismo que la facturación).
- **Carpeta de lecturas de Eurostat**: en Escalación → Eurostat puedes asignar a cada obligación de desempeño una carpeta de Drive.
  - Cada vez que se abre la app (o un programa), se revisa esa carpeta y todas sus subcarpetas.
  - Los archivos nuevos o modificados (.xlsx, .xls, .csv u hojas de Google) se cargan solos como lecturas.
  - «Comprobar ahora» hace la misma revisión a mano.
- **Comentarios con Gemini** (Panel → «✨ Generar comentarios»): redacta comentarios de los resultados del cierre en una tarjeta de texto editable. Necesita la clave `GEMINI_API_KEY` en Configuración del proyecto → Propiedades del script; opcionalmente `GEMINI_MODEL` para elegir el modelo.

## Archivos

| Archivo | Qué es |
|---|---|
| `Code.gs` | Servidor: sirve la página, lista, lee y guarda programas en Drive, guarda las exportaciones, lee la carpeta de lecturas, crea los borradores de Gmail y envía el informe de costes |
| `Index.html` | La app completa, generada con `build.py` a partir de `../index.html`. El código va en base64 para que Google no lo altere |
| `build.py` | Regenera `Index.html` después de cambiar `../index.html`: `python3 build.py` |
| `appsscript.json` | Manifiesto: aplicación web que se ejecuta con la cuenta de quien la abre |

## Cómo montarlo (una vez)

1. Entra en <https://script.google.com> y pulsa **Nuevo proyecto**. Ponle un nombre, por ejemplo «Accounting model».
2. **Code.gs**: borra lo que trae y pega el contenido de `Code.gs`.
3. **Index.html**: pulsa el botón **+** junto a «Archivos» y elige **HTML**. Nómbralo exactamente `Index` y pega el contenido de `Index.html`.
4. **Manifiesto**:
   - Ve a ⚙️ Configuración del proyecto y marca «Mostrar el archivo de manifiesto appsscript.json en el editor».
   - Vuelve al editor, abre `appsscript.json` y pega el contenido de este `appsscript.json`.
5. Guarda (💾).
6. Pulsa **Implementar → Nueva implementación** y elige el tipo **Aplicación web**:
   - «Ejecutar como»: **Usuario que accede a la aplicación web**.
   - «Quién tiene acceso»: **Solo yo**, para probar.
   - Pulsa **Implementar**.
7. Autoriza el permiso de Drive. Si aparece «Google no ha verificado esta aplicación», pulsa *Configuración avanzada → Ir a … (no seguro)*: es tu propio script.
8. Copia la **URL de la aplicación web** (termina en `/exec`) y guárdala en marcadores.

## Actualizarlo cuando cambie la app

1. Regenera `Index.html` con `python3 build.py`. Después sustituye el contenido de `Index.html` en el editor por el nuevo.
2. Ve a **Implementar → Gestionar implementaciones → ✏️ Editar**, elige **Versión: Nueva versión** y pulsa **Implementar**. La URL `/exec` no cambia.

## Compartirlo con el equipo (varios usuarios)

1. **Acceso**: en la implementación elige «Quién tiene acceso: **Cualquier usuario de tu organización**». Con «Ejecutar como: usuario que accede», cada persona lee y guarda con **sus propios** permisos de Drive.
2. **Carpeta común**:
   - Crea una carpeta en Drive o en una unidad compartida y compártela con el equipo con permiso de *Editor*.
   - Copia su ID: es la parte final de la URL de la carpeta, `drive.google.com/drive/folders/`**`ESTE_ID`**.
   - Pégalo en `Code.gs` → `const FOLDER_ID = 'ESTE_ID';`. Guarda y publica una nueva versión.
   - A partir de ahí todos ven y guardan los mismos programas.
   - Si dejas `FOLDER_ID` vacío, cada persona trabaja en su propia carpeta «Accounting model».
3. **Dos personas a la vez**:
   - Al guardar, la app comprueba si otra persona ha guardado ese programa en Drive desde que tú lo abriste.
   - Si es así, avisa y te deja elegir entre **sobrescribir** o **cancelar**. Si cancelas, puedes reabrir el programa para ver sus cambios, o usar «Guardar como…» con otro nombre.
   - El guardado usa un bloqueo, así que dos guardados simultáneos no se pisan.

## Notas

- Mientras trabajas, los datos también se guardan en el navegador, como en la versión local. «Guardar» (o Ctrl/Cmd + S) los sube a Drive.
- Para abrir los `.json` guardados con la versión local, usa «Abrir de Google Drive… → Subir desde el ordenador…» o súbelos a la carpeta de Drive.
- La importación de Excel/CSV y la de lecturas de Eurostat funcionan igual que en la versión local: desde el ordenador o pegando celdas. Los cobros se pueden pegar desde Excel o cualquier tabla (Ctrl/Cmd+V en la pestaña Cobros).
- El modelo de la app de escalación (.json) se importa desde el ordenador; «Exportar…» lo guarda en la carpeta de Drive para abrirlo en la app de escalación.
- El plan de cuentas se exporta a la carpeta de Drive y se importa desde el ordenador.
- **Archivos compartidos solo para ver**: quien abre un programa en el que solo es lector lo ve marcado como «solo lectura». Puede trabajar con él, pero «Guardar» le lleva a «Guardar como…» para crear su propia copia: el original no se puede sobrescribir. Esto depende de «Ejecutar como: Usuario que accede a la aplicación web»; con «Ejecutar como: Yo», todo se guardaría con tu cuenta y cualquiera que abra la app podría sobrescribir tus archivos.
- Versiones: con la opción del menú ⋯ «Guardar las 10 últimas versiones», cada vez que guardas se hace también una copia en la subcarpeta «Versiones» de la carpeta de la aplicación (una carpeta por programa; se conservan las 10 últimas y las anteriores van a la papelera). «Versiones anteriores…» permite recuperarlas. Necesita el Code.gs de la versión 4.22.0 o posterior.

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

- 4.45.0: Análisis fase 2: subtotales plegables en filas y columnas, doble clic en una celda para ver el detalle (con exportación a Excel), colores por umbral (reglas por valor) y «✨ Pedir a la IA» en varios pasos (plan, preguntas, construcción y comprobación), con varias piezas y destino Panel / pestaña / pestaña nueva con comentario, «Deshacer» del conjunto y «Pensar más» (la IA razona con más profundidad).
- 4.44.0: Análisis más completo: filtros en los campos de filas y columnas (elementos, etiqueta, valor), periodos (agrupar por mes, trimestre, año o acumulado del año; rangos de meses), «Mostrar como» por valor (% de fila/columna, diferencia y % con el anterior, frente al año anterior, acumulado, ranking), «Comparar periodos» y campos calculados.
- 4.43.0: en la solicitud de contabilización, botón «Vista previa» del adjunto generado (con el formato real de la plantilla interpretada, módulo de interpretación 2.0).
- 4.42.1: al cancelar la elección de proveedor de IA en «Generar comentarios» ya no sale una alerta de error.
- 4.42.0: «Solicitar contabilización…» puede usar como adjunto una «plantilla interpretada» (app Modelo interpretación): elige formato, correspondencias automáticas y el Excel/CSV sale con el formato de la plantilla. El módulo común de IA admite archivos adjuntos (solo Gemini los recibe).
- 4.41.0: Datos reales › Facturas: columna «Archivo» por factura (adjuntar/arrastrar, abrir, desvincular) y «Carpeta de facturas en Drive»; Ajustes de consolidación: «Solicitar contabilización…» por email (plantilla con variables, 4 idiomas, Excel adjunto, borrador en Gmail). Necesita el Code.gs de esta versión (saveAttachment con subcarpetas).
- 4.40.0: orden (etiqueta/valor), top N con fila «Resto» y barra «✨ Pedir a la IA» en la pestaña Análisis.
- 4.39.0: módulo común de IA y botón «Pautas…» en el Panel para guiar «Generar comentarios»; dentro de la Suite la IA se configura desde el portal (✨ IA).
