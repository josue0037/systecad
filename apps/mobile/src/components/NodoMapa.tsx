import React, { useEffect, useRef } from 'react';
import { Platform, Text, View } from 'react-native';
import { colors } from '../theme';
import type { Nodo } from '../api/resources';

const markerColor: Record<string, string> = {
  OPERATIVO: '#188A42',
  MANTENIMIENTO: '#F59E0B',
  FALLA: '#D93025',
};

/**
 * Mapa de nodos — solo funciona en web (MapLibre GL puro, tiles OSM).
 * En mobile renderiza un placeholder con la lista de nodos.
 */
export function NodoMapa({
  nodos,
  onSelect,
  centro,
}: {
  nodos: Nodo[];
  onSelect?: (n: Nodo) => void;
  centro?: { lat: number; lng: number };
}) {
  const divRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const markers = useRef<any[]>([]);

  // --- Web: mapa MapLibre GL ---
  useEffect(() => {
    if (Platform.OS !== 'web' || !divRef.current) return;
    let map: any;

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
      if (!divRef.current) return;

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
      map?.remove();
    };
  }, [nodos, onSelect, centro]);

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
            📍 Mapa disponible en versión web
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