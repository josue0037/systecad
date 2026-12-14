# Beta sin internet (torres sin señal)

## Qué se guarda en el dispositivo

| Qué | Dónde | Cuándo |
|---|---|---|
| La app (página, JavaScript, fotos del catálogo) | Service worker `public/sw.js` (Cache Storage) | Al entrar con internet. La lista sale de `dist/sw-archivos.json`, que escribe `version-json.mjs` al publicar. |
| Última versión de cada nodo compartido, sus reportes y solicitudes | IndexedDB `systecad-sin-conexion` (`respuestas`) | Al abrir **Mis nodos** con internet (`guardarCopiasCompartidos`) y en cada lectura de `/api/nodos…` |
| Fotos del lienzo (`/api/topologia/foto?id=`) y de reportes | Cache Storage / IndexedDB | Al verlas con internet |
| Reportes, observaciones y solicitudes hechos sin red | IndexedDB `systecad-sin-conexion` (`cola`) | Al mandarlos sin internet |

La página `/` siempre va primero a la red (el servidor sigue decidiendo si la
sesión vale). Solo si no hay red, o tarda más de 4 s, se usa la copia.

Al **cerrar sesión** se borra todo lo anterior (service worker, cachés,
IndexedDB y el usuario guardado). Si hay envíos pendientes, la confirmación lo dice.

## Cola de envíos y versiones (`src/beta/cola.ts`, `src/beta/pendientes.ts`)

Al volver la red (evento `online`, al abrir la app y cada minuto) cada envío:

1. Lee la versión actual del nodo.
2. Si es la misma sobre la que se hizo, se manda.
3. Si cambió, **no se manda**: arriba aparece el aviso con tres opciones:
   - **Mandar así**: reporte marcado con la versión anterior; la solicitud se manda con su base (el validador la junta con `fusionarNodos`, igual que hoy).
   - **Cambiar antes**: el reporte se abre para corregirlo; la solicitud se junta con la versión nueva y el borrador se abre para revisarla.
   - **Descartar**: se quita de la cola (el borrador de una solicitud se queda).

Una sesión vencida no saca al técnico de lo que hace: el envío queda como
"vuelve a entrar" y se manda después de entrar otra vez.

## Botón atrás (`src/beta/atras.ts`)

La beta deja una entrada de historial de guarda. Atrás cierra la ventana o el
panel abierto, regresa a la vista anterior (contenedor, escala) o a Lienzo; en
el inicio avisa y solo un segundo atrás sale de Systecad.
