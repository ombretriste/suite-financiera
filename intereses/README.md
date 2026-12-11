# Intereses de Demora

La app calcula intereses por pagos tardíos con el tipo del BCE correspondiente a cada proveedor. Permite aplicar retención, exportar a Excel o a Google Sheets y trabajar en español, inglés, francés y alemán.

## Formas de uso

- **Local:** abre `index.html` en el navegador.
- **Aplicación web de Apps Script:** usa los archivos de `apps-script/`.

La app puede conectarse al almacén en la nube de Suite Financiera mediante `STORE_URL`. Así usa los mismos archivos tanto al abrirla por separado como desde el portal de la Suite.

## Compilar Apps Script

```sh
python3 apps-script/build.py
```

El script genera `apps-script/Index.html` desde `index.html` e incorpora `suite/store/cloud.js`. Esa ruta pertenece al repositorio `suite-financiera`; al compilar desde el repositorio independiente `intereses-demora`, se necesita también ese archivo en la ruta esperada. `apps-script/Index.html` ya compilado está incluido en este repositorio.

## Clave del almacén

`STORE_SECRET` debe mantenerse fuera del repositorio. Antes de publicar, configura la misma clave secreta en `suite/store/Code.gs`, `intereses/apps-script/Code.gs` y en `Code.gs` de la Suite compilada. Si el código fuente contiene `PEGA_AQUI_STORE_SECRET`, reemplázalo con la clave antes de pegarlo en Apps Script. No guardes ni publiques el valor real en GitHub.
