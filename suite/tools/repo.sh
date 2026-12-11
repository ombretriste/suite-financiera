#!/bin/sh
# Repositorios de GitHub de la Suite sin carpetas .git dentro de Desktop/Claude:
#   sh suite/tools/repo.sh suite     <orden git…>   → ombretriste/suite-financiera (suite/ + las 7 apps)
#   sh suite/tools/repo.sh intereses <orden git…>   → ombretriste/intereses-demora (solo intereses/)
# Ejemplo: sh suite/tools/repo.sh suite status ; sh suite/tools/repo.sh suite commit -am "…" ; … push
# La clave STORE_SECRET nunca se sube: el filtro «storesecret» la cambia por PEGA_AQUI_STORE_SECRET al hacer commit.
R="$(cd "$(dirname "$0")/../.." && pwd)"
case "$1" in
  suite) G="$R/.repos/suite.git"; W="$R" ;;
  intereses) G="$R/.repos/intereses.git"; W="$R/intereses" ;;
  *) echo "uso: repo.sh suite|intereses <orden git>"; exit 1 ;;
esac
shift
exec git --git-dir="$G" --work-tree="$W" "$@"
