# Suite Financiera

La Suite es un portal que reúne siete aplicaciones en un único proyecto de Google Apps Script: `Code.gs` e `Index.html`. El almacén en la nube está en `suite/store/` y se implementa como proyecto aparte. Intereses de Demora también puede implementarse como proyecto independiente; usa ese mismo almacén.

## Carpetas

| Carpeta | Contenido |
|---|---|
| `suite/` | Portal y proyecto de Apps Script de la Suite |
| `suite/store/` | Proyecto independiente del almacén en la nube |
| `consolidacion/` | Modelo contable |
| `escalacion/` | Escalación de Pagos |
| `modelocaja/` | Modelo de caja |
| `intereses/` | Intereses de Demora |
| `calendario/` | Calendario de Auditoría |
| `auditoria/` | Gestión de Auditoría |
| `graficos/` | Cuadros y Gráficos |

## Compilar

Desde la raíz del repositorio, compila las apps que hayan cambiado y después la Suite:

```sh
python3 <app>/apps-script/build.py
python3 suite/apps-script/build.py
```

Por ejemplo, para Intereses: `python3 intereses/apps-script/build.py`. Ese script genera `intereses/apps-script/Index.html` y lee `suite/store/cloud.js`; por eso necesita estar disponible el contenido de `suite/` del repositorio `suite-financiera`. El compilador de la Suite genera `suite/apps-script/Code.gs` e `Index.html` usando las siete apps y el portal.

Para comprobar que el contenido pegado en Apps Script coincide con un archivo local, usa:

```sh
python3 suite/tools/hash.py suite/apps-script/Code.gs suite/apps-script/Index.html
```

Compara la longitud y la huella que imprime con el contenido del editor de Apps Script, según las instrucciones de `suite/tools/hash.py`.

## Publicar

En cada proyecto de Apps Script, pega los archivos generados `Code.gs` e `Index.html` en los archivos correspondientes del editor. Guarda y, en **Implementar → Gestionar implementaciones**, edita la implementación y selecciona **Nueva versión**. Publica así tanto la Suite como la app independiente de Intereses cuando actualices ambas.

## Clave del almacén

`STORE_SECRET` debe mantenerse fuera del repositorio. Antes de publicar, configura la misma clave secreta en `suite/store/Code.gs`, `intereses/apps-script/Code.gs` y el `Code.gs` compilado de la Suite (`suite/apps-script/Code.gs`). Si el código fuente contiene `PEGA_AQUI_STORE_SECRET`, reemplázalo con la clave antes de pegarlo en Apps Script. No guardes ni publiques el valor real en GitHub.

## Repositorios

Este repositorio (`suite-financiera`) y `intereses-demora` (solo la carpeta `intereses/`) se manejan desde la misma
carpeta de trabajo con `suite/tools/repo.sh`, que guarda Git fuera de las carpetas de las apps:

```sh
sh suite/tools/repo.sh suite status
sh suite/tools/repo.sh suite add -A && sh suite/tools/repo.sh suite commit -m "…" && sh suite/tools/repo.sh suite push
sh suite/tools/repo.sh intereses add -A && sh suite/tools/repo.sh intereses commit -m "…" && sh suite/tools/repo.sh intereses push
```

Al hacer commit, el filtro `storesecret` cambia el valor de `STORE_SECRET` por `PEGA_AQUI_STORE_SECRET`, así que la
clave real solo existe en la copia local.
