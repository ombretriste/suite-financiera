# Flujos de caja

Analiza el free cash flow mensual de un grupo consolidado a partir de archivos Excel, con ajustes manuales, exportación y modelos guardados en Drive.

## Publicación

Como Escalación, publica `apps-script` como aplicación web de Google Apps Script: configura el acceso del equipo, guarda el proyecto y despliega una nueva versión. La app pertenece a la Suite Financiera y usa su almacén común cuando está dentro del portal.

## IA

En ⋯ → Configurar IA se elige Gemini o Daisei y si la llamada se hace desde el servidor o el navegador. Las claves de usuario se guardan en UserProperties de Apps Script o en el almacenamiento local del navegador; la clave de proyecto de Gemini permanece en ScriptProperties.

## Novedades

- 1.4.0: Análisis fase 2: subtotales plegables en filas y columnas, doble clic en una celda para ver el detalle (con exportación a Excel), colores por umbral (reglas por valor) y «✨ Pedir a la IA» en varios pasos (plan, preguntas, construcción y comprobación), con varias piezas y destino Panel / pestaña / pestaña nueva con comentario, «Deshacer» del conjunto y «Pensar más» (la IA razona con más profundidad).
- 1.3.0: Análisis más completo: filtros en los campos de filas y columnas (elementos, etiqueta, valor), periodos (agrupar por mes, trimestre, año o acumulado del año; rangos de meses), «Mostrar como» por valor (% de fila/columna, diferencia y % con el anterior, frente al año anterior, acumulado, ranking), «Comparar periodos» y campos calculados.
- 1.2.2: al cancelar la elección de proveedor de IA en «Generar comentarios» ya no sale una alerta de error.
- 1.2.1: el módulo común de IA admite archivos adjuntos (solo Gemini los recibe).
- 1.2.0: orden (etiqueta/valor), top N con fila «Resto» y barra «✨ Pedir a la IA» en la pestaña Análisis.
- 1.1.0: módulo común de IA (aiAsk/aiChat) y botón «Pautas…» en el Panel para guiar los comentarios generados; dentro de la Suite la IA se configura desde el portal (✨ IA).
