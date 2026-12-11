#!/usr/bin/env python3
"""Huella de un archivo para comprobar que lo pegado en el editor de Apps Script es idéntico al local.

Uso: python3 suite/tools/hash.py <archivo> [<archivo>…]
Imprime «longitud huella» por archivo: longitud en unidades UTF-16 y hash 31 (como String.charCodeAt en JS).
En el editor de Apps Script se compara con:
  monaco.editor.getModels().map(m=>{const s=m.getValue();let h=0;for(let i=0;i<s.length;i++)h=(Math.imul(h,31)+s.charCodeAt(i))>>>0;return [m.uri.path,s.length,h]})
"""
import sys

for path in sys.argv[1:]:
    s = open(path, encoding='utf-8').read()
    u = s.encode('utf-16-le'); h = 0
    for i in range(0, len(u), 2):
        h = (h * 31 + int.from_bytes(u[i:i + 2], 'little')) & 0xffffffff
    print(f'{path}  {len(u) // 2}  {h}')
