import React, { useEffect, useRef, useState } from 'react';
import { Platform, Text, View } from 'react-native';
import { colors, estadoColor } from '../theme';
import { nombreDispositivoEnlace } from './EnlaceOverlay';
import type { Enlace, Nodo } from '../api/resources';

const markerColor: Record<string, string> = {
  OPERATIVO: '#188A42',
  MANTENIMIENTO: '#F59E0B',
  FALLA: '#D93025',
};

/** Trazo curvo nodo-a-nodo (arco cuadrático): el trazo une ambos marcadores
 *  y se levanta en perpendicular para que TX y RX no se encimen. */
function arco(
  a: [number, number],
  b: [number, number],
  curvatura = 0.12,
  pasos = 32,
): [number, number][] {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const dist = Math.hypot(dx, dy) || 0.0001;
  // Perpendicular normalizada (-dy, dx) / dist
  const nx = -dy / dist;
  const ny = dx / dist;
  const lift = dist * curvatura;
  const mx = (a[0] + b[0]) / 2 + nx * lift;
  const my = (a[1] + b[1]) / 2 + ny * lift;
  const pts: [number, number][] = [];
  for (let i = 0; i <= pasos; i++) {
    const t = i / pasos;
    const u = 1 - t;
    pts.push([
      u * u * a[0] + 2 * u * t * mx + t * t * b[0],
      u * u * a[1] + 2 * u * t * my + t * t * b[1],
    ]);
  }
  return pts;
}

/** Un leg se considera en falla si no está ACTIVO/OPERATIVO (vault HU-02: rojo discontinuo). */
function esFalla(estado: string | undefined): boolean {
  return estado !== 'ACTIVO' && estado !== 'OPERATIVO';
}

/**
 * Mapa de nodos — solo funciona en web (MapLibre GL puro, tiles OSM libres).
 * En mobile renderiza un placeholder con la lista de nodos.
 *
 * `enlaces`: trazo curvo nodo-a-nodo por sentido (vault RF-13/HU-02):
 * TX (origen→destino) arco por arriba, RX arco por abajo, cada uno con el
 * color de su leg. Falla = línea más gruesa y discontinua [2,2]. Punto medio
 * + etiqueta hacen legible el flujo. Las líneas son clicables (capas de hit
 * invisibles): `onSelectEnlace` abre el overlay con el par emisor→receptor.
 */
export function NodoMapa({
  nodos,
  enlaces,
  onSelect,
  onSelectEnlace,
  centro,
}: {
  nodos: Nodo[];
  enlaces?: Enlace[];
  onSelect?: (n: Nodo) => void;
  /** Clic en la línea de un enlace: abre el overlay emisor→receptor. */
  onSelectEnlace?: (e: Enlace) => void;
  centro?: { lat: number; lng: number };
}) {
  const divRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const markers = useRef<any[]>([]);
  const [mapReady, setMapReady] = useState(false);
  // Refs vivas para los handlers del mapa (el mapa persiste entre renders).
  const enlacesRef = useRef(enlaces ?? []);
  enlacesRef.current = enlaces ?? [];
  const onSelectEnlaceRef = useRef(onSelectEnlace);
  onSelectEnlaceRef.current = onSelectEnlace;
  // Mapa que ya tiene registrados los clics en líneas (se registra una vez
  // por instancia de mapa; al recrearse se vuelve a registrar).
  const clicRegistrado = useRef<any>(null);

  // --- Web: mapa MapLibre GL ---
  useEffect(() => {
    if (Platform.OS !== 'web' || !divRef.current) return;
    let map: any;
    setMapReady(false);

    // CSS de MapLibre via <link> (evita importar .css por Metro)
    const cssId = 'maplibre-gl-css';
    if (!document.getElementById(cssId)) {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.id = cssId;
      link.href =
        'https://unpkg.com/maplibre-gl@latest/dist/maplibre-gl.css';
      document.head.appendChild(link);
    }

    import('maplibre-gl').then((maplibregl) => {
      if (!divRef.current) return; // guarda race: el contenedor ya cambió

      map = new maplibregl.Map({
        container: divRef.current,
        style: {
          version: 8,
          sources: {
            osm: {
              type: 'raster',
              tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
              tileSize: 256,
              attribution: '© OpenStreetMap contributors',
            },
          },
          layers: [
            { id: 'osm', type: 'raster', source: 'osm', minzoom: 0, maxzoom: 19 },
          ],
        },
        center: [centro?.lng ?? -99.1332, centro?.lat ?? 19.4326],
        zoom: centro ? 12 : 10,
      });

      map.addControl(new maplibregl.NavigationControl(), 'top-right');
      mapRef.current = map;
      setMapReady(true);

      markers.current.forEach((m) => m.remove());
      markers.current = [];

      nodos.forEach((n) => {
        if (!n.latitud || !n.longitud) return;
        const el = document.createElement('div');
        el.style.cssText = `width:14px;height:14px;border-radius:50%;background:${
          markerColor[n.estadoOperativo] ?? colors.primary
        };border:2px solid white;box-shadow:0 1px 4px rgba(0,0,0,0.3);cursor:pointer;`;
        // Popup con DOM seguro (textContent) — evita stored XSS vía
        // nombreNodo/direccionFisica (que vienen de la BD) y no depende
        // del sanitizer de maplibre (GHSA-jrc7-96c5-q579).
        const popupEl = document.createElement('div');
        popupEl.style.cssText = 'font-family:system-ui,sans-serif;padding:4px';
        const nombre = document.createElement('b');
        nombre.textContent = n.nombreNodo;
        popupEl.appendChild(nombre);
        popupEl.appendChild(document.createElement('br'));
        const estado = document.createElement('span');
        estado.style.cssText = `color:${markerColor[n.estadoOperativo] ?? '#111'};font-size:12px`;
        estado.textContent = n.estadoOperativo;
        popupEl.appendChild(estado);
        if (n.direccionFisica) {
          popupEl.appendChild(document.createElement('br'));
          const dir = document.createElement('span');
          dir.style.cssText = 'font-size:11px';
          dir.textContent = n.direccionFisica;
          popupEl.appendChild(dir);
        }
        // Flujo del nodo (RF-13/HU-02): qué enlaces emite y cuáles recibe, a
        // nivel de dispositivo (emisor→receptor). Clic en la línea → overlay.
        const emite = (enlaces ?? []).filter((e) => e.nodoOrigen?.id === n.id);
        const recibe = (enlaces ?? []).filter((e) => e.nodoDestino?.id === n.id);
        const agregarLineaFlujo = (prefijo: string, texto: string) => {
          popupEl.appendChild(document.createElement('br'));
          const linea = document.createElement('span');
          linea.style.cssText = 'font-size:11px';
          const b = document.createElement('b');
          b.textContent = prefijo;
          linea.appendChild(b);
          linea.appendChild(document.createTextNode(texto));
          popupEl.appendChild(linea);
        };
        emite.slice(0, 5).forEach((e) => {
          agregarLineaFlujo(
            'Emite a ',
            `${e.nodoDestino?.nombreNodo ?? '—'} (${nombreDispositivoEnlace(e.instanciaEmisora, e.equipoEmisor)} ➜ ${nombreDispositivoEnlace(e.instanciaReceptora, e.equipoReceptor)})`,
          );
        });
        if (emite.length > 5) agregarLineaFlujo('', `…y ${emite.length - 5} más`);
        recibe.slice(0, 5).forEach((e) => {
          agregarLineaFlujo(
            'Recibe de ',
            `${e.nodoOrigen?.nombreNodo ?? '—'} (${nombreDispositivoEnlace(e.instanciaEmisora, e.equipoEmisor)} ➜ ${nombreDispositivoEnlace(e.instanciaReceptora, e.equipoReceptor)})`,
          );
        });
        if (recibe.length > 5) agregarLineaFlujo('', `…y ${recibe.length - 5} más`);
        if (emite.length === 0 && recibe.length === 0) {
          agregarLineaFlujo('', 'Sin enlaces RF registrados');
        }
        const marker = new maplibregl.Marker({ element: el })
          .setLngLat([n.longitud, n.latitud])
          .setPopup(new maplibregl.Popup({ offset: 12 }).setDOMContent(popupEl))
          .addTo(map);
        el.addEventListener('click', () => onSelect?.(n));
        markers.current.push(marker);
      });
    });

    return () => {
      markers.current.forEach((m) => m.remove());
      markers.current = [];
      setMapReady(false);
      map?.remove();
    };
    // `onSelect` se memoiza con useCallback en los consumidores: si viene
    // como closure nueva re-crearíamos el mapa en cada render.
  }, [nodos, enlaces, onSelect, centro]);

  // --- Trazos de enlaces por sentido (nodo-a-nodo en curva, vault HU-02/RF-13) ---
  // TX = arco por arriba, RX = arco por abajo; falla = rojo discontinuo.
  // Efecto separado: no recrea el mapa cuando cambian los enlaces.
  useEffect(() => {
    const map = mapRef.current;
    if (Platform.OS !== 'web' || !map || !mapReady) return;

    const features: any[] = [];
    const puntosMedios: any[] = [];
    // Fan-out: varios enlaces entre el mismo par no se enciman.
    const porPar = new Map<string, number>();
    for (const e of enlaces ?? []) {
      const o = e.nodoOrigen;
      const d = e.nodoDestino;
      if (!o || !d) continue;
      const n1 = nodos.find((n) => n.id === o.id);
      const n2 = nodos.find((n) => n.id === d.id);
      if (!n1 || !n2 || !n1.latitud || !n1.longitud || !n2.latitud || !n2.longitud) continue;
      const parKey = [o.id, d.id].sort().join('|');
      const idx = porPar.get(parKey) ?? 0;
      porPar.set(parKey, idx + 1);
      const fan = idx * 0.04; // abre en abanico si hay varios enlaces en el mismo par
      const a: [number, number] = [n1.longitud, n1.latitud];
      const b: [number, number] = [n2.longitud, n2.latitud];
      const lineaTx = arco(a, b, 0.12 + fan);
      const lineaRx = arco(a, b, -(0.12 + fan));
      const colorTx = estadoColor[e.estadoLegTx] ?? '#188A42';
      const colorRx = estadoColor[e.estadoLegRx] ?? '#188A42';
      const malTx = esFalla(e.estadoLegTx);
      const malRx = esFalla(e.estadoLegRx);
      const etiqueta = `${n1.nombreNodo} → ${n2.nombreNodo}`;
      features.push(
        { type: 'Feature', properties: { leg: 'tx', mal: malTx, color: colorTx, enlaceId: e.id, label: etiqueta }, geometry: { type: 'LineString', coordinates: lineaTx } },
        { type: 'Feature', properties: { leg: 'rx', mal: malRx, color: colorRx, enlaceId: e.id, label: etiqueta }, geometry: { type: 'LineString', coordinates: lineaRx } },
      );
      const midTx = lineaTx[Math.floor(lineaTx.length / 2)];
      const midRx = lineaRx[Math.floor(lineaRx.length / 2)];
      puntosMedios.push(
        { type: 'Feature', properties: { leg: 'tx', color: colorTx, enlaceId: e.id, label: `TX ${etiqueta}` }, geometry: { type: 'Point', coordinates: midTx } },
        { type: 'Feature', properties: { leg: 'rx', color: colorRx, enlaceId: e.id, label: `RX ${etiqueta}` }, geometry: { type: 'Point', coordinates: midRx } },
      );
    }

    const CAPAS_CLIC = ['enlaces-tx-hit', 'enlaces-rx-hit'];

    try {
      const fuente = map.getSource('enlaces');
      const fuenteMid = map.getSource('enlaces-mid');
      if (fuente) {
        fuente.setData({ type: 'FeatureCollection', features });
        fuenteMid?.setData({ type: 'FeatureCollection', features: puntosMedios });
      } else {
        map.addSource('enlaces', {
          type: 'geojson',
          data: { type: 'FeatureCollection', features },
        });
        map.addSource('enlaces-mid', {
          type: 'geojson',
          data: { type: 'FeatureCollection', features: puntosMedios },
        });
        const capaLinea = (id: string, leg: string, mal: boolean, offset: number) => {
          map.addLayer({
            id,
            type: 'line',
            source: 'enlaces',
            filter: ['all', ['==', ['get', 'leg'], leg], ['==', ['get', 'mal'], mal]],
            layout: { 'line-join': 'round', 'line-cap': 'round' },
            paint: {
              'line-color': ['get', 'color'],
              'line-width': mal ? 4 : 3,
              'line-offset': offset,
              ...(mal ? { 'line-dasharray': [2, 2] } : {}),
            },
          });
        };
        // Sólido = leg OK; discontinuo = leg en falla (vault: rojo discontinuo).
        capaLinea('enlaces-tx-ok', 'tx', false, 0);
        capaLinea('enlaces-tx-mal', 'tx', true, 0);
        capaLinea('enlaces-rx-ok', 'rx', false, 0);
        capaLinea('enlaces-rx-mal', 'rx', true, 0);
        // Capas de "hit" invisibles pero anchas: las líneas de 3-4px son
        // difíciles de clicar; estas de 18px capturan el clic cómodamente.
        const capaHit = (id: string, leg: string, offset: number) => {
          map.addLayer({
            id,
            type: 'line',
            source: 'enlaces',
            filter: ['==', ['get', 'leg'], leg],
            layout: { 'line-join': 'round', 'line-cap': 'round' },
            paint: { 'line-color': '#000000', 'line-opacity': 0, 'line-width': 18, 'line-offset': offset },
          });
        };
        capaHit('enlaces-tx-hit', 'tx', 0);
        capaHit('enlaces-rx-hit', 'rx', 0);
        // Puntos medios + etiquetas: hacen legible el trazo nodo-a-nodo.
        map.addLayer({
          id: 'enlaces-mid-punto',
          type: 'circle',
          source: 'enlaces-mid',
          paint: { 'circle-color': ['get', 'color'], 'circle-radius': 5, 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 2 },
        });
        map.addLayer({
          id: 'enlaces-mid-label',
          type: 'symbol',
          source: 'enlaces-mid',
          layout: {
            'text-field': ['get', 'label'],
            'text-size': 11,
            'text-offset': [0, -1.2],
            'text-anchor': 'bottom',
          },
          paint: { 'text-color': '#17202E', 'text-halo-color': '#ffffff', 'text-halo-width': 2 },
        });
      }

      // Clic en la línea → overlay del enlace (una vez por instancia de mapa).
      if (clicRegistrado.current !== map) {
        clicRegistrado.current = map;
        const alClicLinea = (ev: any) => {
          const feats = map.queryRenderedFeatures(ev.point, { layers: CAPAS_CLIC });
          const id = feats[0]?.properties?.enlaceId;
          if (!id) return;
          const enlace = enlacesRef.current.find((x) => x.id === id);
          if (enlace) onSelectEnlaceRef.current?.(enlace);
        };
        map.on('click', 'enlaces-tx-hit', alClicLinea);
        map.on('click', 'enlaces-rx-hit', alClicLinea);
        const puntero = () => {
          map.getCanvas().style.cursor = 'pointer';
        };
        const normal = () => {
          map.getCanvas().style.cursor = '';
        };
        map.on('mouseenter', 'enlaces-tx-hit', puntero);
        map.on('mouseenter', 'enlaces-rx-hit', puntero);
        map.on('mouseleave', 'enlaces-tx-hit', normal);
        map.on('mouseleave', 'enlaces-rx-hit', normal);
      }
    } catch {
      // capa ya removida (mapa reconstruido): se recrea en la próxima pasada
    }
  }, [mapReady, nodos, enlaces]);

  // --- Mobile: lista compacta de fallback ---
  if (Platform.OS !== 'web') {
    return (
      <View
        style={{
          backgroundColor: colors.surface,
          borderRadius: 10,
          padding: 12,
        }}
      >
        <View
          style={{
            backgroundColor: '#F0F3F8',
            borderRadius: 8,
            height: 200,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text style={{ fontSize: 14, color: colors.textMuted }}>
            Mapa disponible en versión web
          </Text>
        </View>
      </View>
    );
  }

  return React.createElement('div', {
    ref: divRef as any,
    style: {
      width: '100%',
      height: '100%',
      borderRadius: 10,
      overflow: 'hidden',
    },
  });
}