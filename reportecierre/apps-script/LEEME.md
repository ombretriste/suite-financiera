# Reporte cierre

Carga el Excel mensual de cierre, conserva el histórico de análisis y permite crear paneles y pestañas de informe. Puede leer archivos locales o una carpeta de Drive.

## Publicación independiente

Como Escalación de Pagos, abre el proyecto `apps-script` en Google Apps Script, configura el acceso del equipo y despliega una nueva versión como aplicación web. `FOLDER_ID` permite indicar una carpeta de Drive común; vacío usa «Reporte cierre» en el Drive de cada usuario.

## Suite Financiera

La aplicación también se publica dentro de la Suite Financiera, que gestiona el acceso y el almacén común.

## Novedades

- 1.7.0: Análisis fase 2: subtotales plegables en filas y columnas, doble clic en una celda para ver el detalle (con exportación a Excel), colores por umbral (reglas por valor) y «✨ Pedir a la IA» en varios pasos (plan, preguntas, construcción y comprobación), con varias piezas y destino Panel / pestaña / pestaña nueva con comentario, «Deshacer» del conjunto y «Pensar más» (la IA razona con más profundidad).
- 1.6.0: Análisis más completo: filtros en los campos de filas y columnas (elementos, etiqueta, valor), periodos (agrupar por mes, trimestre, año o acumulado del año; rangos de meses), «Mostrar como» por valor (% de fila/columna, diferencia y % con el anterior, frente al año anterior, acumulado, ranking), «Comparar periodos» y campos calculados.
- 1.5.2: al cancelar la elección de proveedor de IA en «Generar comentarios» ya no sale una alerta de error.
- 1.5.1: el módulo común de IA admite archivos adjuntos (solo Gemini los recibe).
- 1.5.0: orden (etiqueta/valor), top N con fila «Resto» y barra «✨ Pedir a la IA» en la pestaña Análisis.
- 1.4.0: módulo común de IA y botón «Pautas…» en el Panel y en cada pestaña de informe; dentro de la Suite la IA se configura desde el portal (✨ IA).
