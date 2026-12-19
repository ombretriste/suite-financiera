# Escalación de Pagos en Google Apps Script

Esta carpeta tiene todo lo necesario para usar la app como **aplicación web de Google**. Es la misma app que `../index.html`; dentro de Apps Script detecta que está en Google y cambia tres cosas:

- **Guardar / Guardar como… / Abrir** trabajan con **Google Drive**. «Guardar como…» y «Abrir» muestran un navegador de carpetas (carpeta de la aplicación «Escalación de Pagos», Mi unidad o Compartido conmigo). Si otra persona ha guardado el mismo modelo después de que lo abrieras, la app avisa antes de sobrescribirlo.
- **Exportar a Excel** y las plantillas se guardan en esa misma carpeta de Drive.
- En **Facturación**, el botón pasa a ser **«Crear borrador en Gmail»** (no envía nada: deja el correo en Borradores), con los archivos adjuntos de la información del cobro o pago si los tiene.
- **Versiones**: con la opción del menú ⋯ «Guardar las 10 últimas versiones», cada Guardar deja además una copia en la subcarpeta «Versiones» de la carpeta de la aplicación (una carpeta por modelo; las más antiguas van a la papelera). Se recuperan con ⋯ › «Versiones anteriores…». Esos archivos se guardan en la subcarpeta «Adjuntos» de la carpeta de la aplicación.

## Archivos

| Archivo | Qué es |
|---|---|
| `Code.gs` | Servidor: sirve la página y guarda/lee en Drive, crea borradores de Gmail |
| `Index.html` | La app completa, generada con `build.py` a partir de `../index.html` (el código va en base64 para que Google no lo altere) |
| `build.py` | Regenera `Index.html` después de cambiar `../index.html`: `python3 build.py` |
| `appsscript.json` | Manifiesto: aplicación web que se ejecuta con tu cuenta y solo para ti |

## Cómo montarlo (una vez)

1. Entra en <https://script.google.com> → **Nuevo proyecto**. Ponle nombre, por ejemplo «Escalación de Pagos».
2. **Code.gs**: borra lo que trae y pega el contenido de `Code.gs`.
3. **Index.html**: botón **+** junto a «Archivos» → **HTML** → nómbralo exactamente `Index` → pega el contenido de `Index.html`.
4. **Manifiesto**: ⚙️ Configuración del proyecto → marca «Mostrar el archivo de manifiesto appsscript.json en el editor» → vuelve al editor, abre `appsscript.json` y pega el contenido de este `appsscript.json`.
5. Guarda (💾).
6. **Implementar → Nueva implementación** → tipo **Aplicación web** → «Ejecutar como: Usuario que accede a la aplicación web», «Quién tiene acceso: Solo yo» → **Implementar**.
7. Autoriza los permisos que pide (Drive y Gmail). Si sale «Google no ha verificado esta aplicación», pulsa *Configuración avanzada → Ir a … (no seguro)*: es tu propio script.
8. Copia la **URL de la aplicación web** (termina en `/exec`) y guárdala en marcadores.

## Actualizarlo cuando cambie la app

1. Regenera `Index.html` (`python3 build.py`) y sustituye el contenido de `Index.html` en el editor por el nuevo.
2. **Implementar → Gestionar implementaciones → ✏️ Editar → Versión: Nueva versión → Implementar**. La URL `/exec` no cambia.

## Compartirlo con el equipo

En el paso 6 elige «Quién tiene acceso: Cualquier usuario de *tu organización*» (o «Cualquier usuario con cuenta de Google»). Con «Ejecutar como: usuario que accede», cada persona guarda los modelos en **su** Drive y crea los borradores en **su** Gmail. Para trabajar sobre el mismo modelo, comparte la carpeta «Escalación de Pagos» o el .json.

- **Archivos compartidos solo para ver**: quien abre un modelo en el que solo es lector lo ve marcado como «solo lectura». Puede trabajar con él, pero «Guardar» le lleva a «Guardar como…» para crear su propia copia: el original no se puede sobrescribir. Esto depende de «Ejecutar como: Usuario que accede a la aplicación web»; con «Ejecutar como: Yo», todo se guardaría con tu cuenta y cualquiera que abra la app podría sobrescribir tus archivos.

## Carpeta de lecturas de Eurostat

En la pestaña **Escalación**, cada escalación (cliente y proveedores) tiene el apartado **«Carpeta de lecturas en Google Drive»**. Elige una carpeta y ve dejando en ella (o en sus subcarpetas, por ejemplo una por año) las lecturas descargadas de Eurostat (.xlsx, .xls, .csv u hojas de cálculo de Google). Cada vez que se abre la app (y con «Comprobar ahora») se cargan solos los archivos nuevos o modificados, cada uno en el mes de su extracción. La primera vez pedirá permiso para conectarse a servicios externos: es para convertir las hojas de cálculo de Google a Excel.

## Carpeta compartida para el equipo

Por defecto cada persona usa la carpeta «Escalación de Pagos» de su propio Drive. Para que todo el equipo trabaje en la misma carpeta (por ejemplo, en una Unidad compartida), pega su ID en `FOLDER_ID` al principio de `Code.gs` (es la parte final de la dirección de la carpeta en Drive: …/folders/<ID>) y publica una nueva versión.

## Notas

- Los datos también se guardan en el navegador mientras trabajas, como en la versión local; «Guardar» los sube a Drive.
- Los .json guardados con la versión local se pueden abrir desde «Abrir modelo de Google Drive… → Subir desde el ordenador…», o subiéndolos a la carpeta «Escalación de Pagos» de Drive.
- La importación de Excel, CSV y lecturas de Eurostat funciona igual (desde el ordenador o pegando celdas).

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

- 1.32.0: Análisis fase 2: subtotales plegables en filas y columnas, doble clic en una celda para ver el detalle (con exportación a Excel), colores por umbral (reglas por valor) y «✨ Pedir a la IA» en varios pasos (plan, preguntas, construcción y comprobación), con varias piezas y destino Panel / pestaña / pestaña nueva con comentario, «Deshacer» del conjunto y «Pensar más» (la IA razona con más profundidad).
- 1.31.0: Análisis más completo: filtros en los campos de filas y columnas (elementos, etiqueta, valor), periodos (agrupar por mes, trimestre, año o acumulado del año; rangos de meses), «Mostrar como» por valor (% de fila/columna, diferencia y % con el anterior, frente al año anterior, acumulado, ranking), «Comparar periodos» y campos calculados.
- 1.30.0: comentarios con IA en el Panel: «✨ Generar comentarios» (según el periodo) y «Pautas…» para guiarlos; al repetir solo se sustituye lo que puso la IA (si lo editaste, pregunta antes); al cancelar la elección de proveedor no sale alerta.
- 1.29.1: el módulo común de IA admite archivos adjuntos (solo Gemini los recibe).
- 1.29.0: orden (etiqueta/valor), top N con fila «Resto» y barra «✨ Pedir a la IA» en la pestaña Análisis.
