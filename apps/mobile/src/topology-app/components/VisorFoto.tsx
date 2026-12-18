import React, { useEffect, useMemo, useRef, useState } from "react";
import { Image, Modal, PanResponder, Platform, Pressable, StyleSheet, Text, View, type GestureResponderEvent } from "react-native";
import { ChevronLeft, ChevronRight, RotateCcw, X, ZoomIn, ZoomOut } from "lucide-react-native";
import { useZoomGestos } from "../utils/useZoomGestos";
import { fuenteImagen } from "../../plataforma/fuenteImagen";
import {
  ajustada, alternar, limitar, mover, PASO_ZOOM, VISTA_INICIAL, ZOOM_MAX, ZOOM_MIN, zoomEn,
  type Punto, type Tamano, type VistaFoto,
} from "../utils/vistaFoto";

interface Props {
  visible: boolean;
  fotos: string[];
  inicio?: number;
  titulo: string;
  onCerrar: () => void;
}

/** Visor de fotos a pantalla completa: zoom con pellizco, rueda, doble toque o botones, y arrastre para recorrer la foto. */
export default function VisorFoto({ visible, fotos, inicio = 0, titulo, onCerrar }: Props) {
  // en web los clics dentro del modal suben por el árbol de React hasta quien abrió la foto
  // (por ejemplo la fila del catálogo, que abriría la ficha y cerraría el visor): se cortan aquí
  return <Modal visible={visible} transparent animationType="fade" onRequestClose={onCerrar}>
    {visible ? <View style={{ flex: 1 }} {...(Platform.OS === "web" ? { onClick: (e: { stopPropagation: () => void }) => e.stopPropagation() } : {})}>
      <Contenido fotos={fotos} inicio={inicio} titulo={titulo} onCerrar={onCerrar} />
    </View> : null}
  </Modal>;
}

const PASO_TECLA = 60;
const tactil = Platform.OS !== "web" || (typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches);
const DOBLE_TOQUE_MS = 300;

function Contenido({ fotos, inicio, titulo, onCerrar }: Omit<Props, "visible">) {
  const [indice, setIndice] = useState(Math.min(inicio ?? 0, fotos.length - 1));
  const [vista, setVista] = useState<VistaFoto>(VISTA_INICIAL);
  const [caja, setCaja] = useState<Tamano>({ ancho: 1, alto: 1 });
  const [natural, setNatural] = useState<Tamano | null>(null);
  const uri = fotos[indice];
  const mostrada = useMemo(() => ajustada(natural, caja), [natural, caja]);

  // las cuentas del gesto leen siempre lo último sin recrear el PanResponder
  const estado = useRef({ vista, caja, mostrada });
  estado.current = { vista, caja, mostrada };
  const area = useRef<View>(null);
  const origen = useRef<Punto>({ x: 0, y: 0 });

  useEffect(() => {
    setVista(VISTA_INICIAL);
    setNatural(null);
    Image.getSize(uri, (ancho, alto) => setNatural({ ancho, alto }), () => setNatural(null));
  }, [uri]);

  // al girar el teléfono o cambiar la ventana, la foto se vuelve a acomodar dentro del recuadro
  useEffect(() => { setVista(v => limitar(v, mostrada, caja)); }, [mostrada, caja]);

  const aplicar = (f: (v: VistaFoto, m: Tamano, c: Tamano) => VistaFoto) =>
    setVista(v => f(v, estado.current.mostrada, estado.current.caja));
  const desdeCentro = (x: number, y: number): Punto => ({ x: x - estado.current.caja.ancho / 2, y: y - estado.current.caja.alto / 2 });
  const zoomBoton = (factor: number) => aplicar((v, m, c) => zoomEn(v, factor, { x: 0, y: 0 }, m, c));
  const cambiar = (paso: number) => setIndice(i => (i + paso + fotos.length) % fotos.length);

  const gestosZoom = useZoomGestos(area, (factor, p) => aplicar((v, m, c) => zoomEn(v, factor, desdeCentro(p.x, p.y), m, c)), true, true);

  const medirOrigen = () => area.current?.measure?.((_x, _y, _w, _h, pageX, pageY) => { origen.current = { x: pageX, y: pageY }; });

  const pan = useMemo(() => {
    let inicial = VISTA_INICIAL;
    let pellizco: { distancia: number; vista: VistaFoto } | null = null;
    let ultimoToque = 0;
    const dedos = (e: GestureResponderEvent) => e.nativeEvent.touches ?? [];
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => { inicial = estado.current.vista; pellizco = null; },
      onPanResponderMove: (e, g) => {
        const t = dedos(e);
        // en web el pellizco lo atiende useZoomGestos; en el teléfono nativo se calcula aquí
        if (t.length === 2) {
          if (Platform.OS === "web") return;
          const distancia = Math.hypot(t[0].pageX - t[1].pageX, t[0].pageY - t[1].pageY);
          const centro = desdeCentro((t[0].pageX + t[1].pageX) / 2 - origen.current.x, (t[0].pageY + t[1].pageY) / 2 - origen.current.y);
          if (!pellizco) pellizco = { distancia, vista: estado.current.vista };
          else if (pellizco.distancia > 0) {
            const base = pellizco.vista;
            aplicar((_v, m, c) => zoomEn(base, distancia / pellizco!.distancia, centro, m, c));
          }
          return;
        }
        if (pellizco || g.numberActiveTouches > 1) return;
        aplicar((_v, m, c) => mover(inicial, g.dx, g.dy, m, c));
      },
      onPanResponderRelease: (e, g) => {
        if (pellizco || Math.abs(g.dx) > 6 || Math.abs(g.dy) > 6) return;
        const ahora = Date.now();
        if (ahora - ultimoToque < DOBLE_TOQUE_MS) {
          ultimoToque = 0;
          const p = desdeCentro(e.nativeEvent.pageX - origen.current.x, e.nativeEvent.pageY - origen.current.y);
          aplicar((v, m, c) => alternar(v, p, m, c));
        } else ultimoToque = ahora;
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (Platform.OS !== "web" || typeof document === "undefined") return;
    const alTeclear = (e: KeyboardEvent) => {
      const acciones: Record<string, () => void> = {
        "+": () => zoomBoton(PASO_ZOOM), "=": () => zoomBoton(PASO_ZOOM), "-": () => zoomBoton(1 / PASO_ZOOM),
        "0": () => setVista(VISTA_INICIAL), Escape: onCerrar,
        // sin zoom, las flechas de los lados pasan de foto
        ArrowLeft: () => estado.current.vista.escala > ZOOM_MIN || fotos.length < 2 ? aplicar((v, m, c) => mover(v, PASO_TECLA, 0, m, c)) : cambiar(-1),
        ArrowRight: () => estado.current.vista.escala > ZOOM_MIN || fotos.length < 2 ? aplicar((v, m, c) => mover(v, -PASO_TECLA, 0, m, c)) : cambiar(1),
        ArrowUp: () => aplicar((v, m, c) => mover(v, 0, PASO_TECLA, m, c)),
        ArrowDown: () => aplicar((v, m, c) => mover(v, 0, -PASO_TECLA, m, c)),
      };
      const accion = acciones[e.key];
      if (!accion) return;
      e.preventDefault();
      accion();
    };
    document.addEventListener("keydown", alTeclear);
    return () => document.removeEventListener("keydown", alTeclear);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onCerrar, fotos.length]);

  const conZoom = vista.escala > ZOOM_MIN;
  return <View style={styles.fondo} testID="visor-foto" accessibilityViewIsModal>
    <View style={styles.encabezado}>
      <Text accessibilityRole="header" numberOfLines={1} style={styles.titulo}>{titulo}</Text>
      {fotos.length > 1 ? <Text style={styles.contador} testID="visor-foto-contador">{indice + 1} de {fotos.length}</Text> : null}
      <Boton etiqueta="Cerrar foto" onPress={onCerrar} testID="visor-foto-cerrar"><X size={22} color="#fff" /></Boton>
    </View>
    <View ref={area} {...gestosZoom} style={[styles.area, Platform.OS === "web" && ({ cursor: conZoom ? "grab" : "zoom-in", touchAction: "none" } as object)]}
      onLayout={e => { setCaja({ ancho: e.nativeEvent.layout.width, alto: e.nativeEvent.layout.height }); medirOrigen(); }}
      {...pan.panHandlers} testID="visor-foto-area">
      <Image source={fuenteImagen(uri)} resizeMode="contain" accessibilityLabel={titulo} testID="visor-foto-imagen"
        style={{ width: caja.ancho, height: caja.alto, transform: [{ translateX: vista.x }, { translateY: vista.y }, { scale: vista.escala }] }} />
      {fotos.length > 1 ? <>
        <Boton etiqueta="Foto anterior" onPress={() => cambiar(-1)} estilo={[styles.flecha, { left: 8 }]} testID="visor-foto-anterior"><ChevronLeft size={24} color="#fff" /></Boton>
        <Boton etiqueta="Foto siguiente" onPress={() => cambiar(1)} estilo={[styles.flecha, { right: 8 }]} testID="visor-foto-siguiente"><ChevronRight size={24} color="#fff" /></Boton>
      </> : null}
    </View>
    <View style={styles.controles}>
      <Boton etiqueta="Alejar foto" onPress={() => zoomBoton(1 / PASO_ZOOM)} desactivado={!conZoom} testID="visor-foto-alejar"><ZoomOut size={21} color="#fff" /></Boton>
      <Text accessibilityLiveRegion="polite" style={styles.porcentaje} testID="visor-foto-zoom">{Math.round(vista.escala * 100)} %</Text>
      <Boton etiqueta="Acercar foto" onPress={() => zoomBoton(PASO_ZOOM)} desactivado={vista.escala >= ZOOM_MAX} testID="visor-foto-acercar"><ZoomIn size={21} color="#fff" /></Boton>
      <Boton etiqueta="Ver la foto completa" onPress={() => setVista(VISTA_INICIAL)} desactivado={!conZoom} testID="visor-foto-restablecer"><RotateCcw size={19} color="#fff" /></Boton>
    </View>
    <Text style={styles.ayuda}>{tactil ? "Pellizca o toca dos veces para acercar · Arrastra para recorrer la foto" : "Rueda o doble clic para acercar · Arrastra para recorrer la foto"}</Text>
  </View>;
}

function Boton({ etiqueta, onPress, desactivado, estilo, testID, children }: {
  etiqueta: string; onPress: () => void; desactivado?: boolean; estilo?: object; testID?: string; children: React.ReactNode;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={etiqueta} accessibilityState={{ disabled: !!desactivado }} disabled={desactivado}
    onPress={onPress} testID={testID} style={({ hovered }: any) => [styles.boton, hovered && !desactivado && styles.botonHover, desactivado && styles.desactivado, estilo]}>
    {children}
  </Pressable>;
}

const styles = StyleSheet.create({
  fondo: { flex: 1, backgroundColor: "#111827", padding: 12, gap: 6 },
  encabezado: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 12 },
  titulo: { flex: 1, color: "#fff", fontSize: 15, fontWeight: "600" },
  contador: { color: "#D1D5DB", fontSize: 13, fontVariant: ["tabular-nums"] },
  // fondo claro: las fotos del catálogo traen fondo transparente y muchos equipos son negros
  area: { flex: 1, overflow: "hidden", alignItems: "center", justifyContent: "center", borderRadius: 10, backgroundColor: "#F3F4F6" },
  flecha: { position: "absolute", top: "50%", marginTop: -21 },
  controles: { minHeight: 52, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 14 },
  boton: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", backgroundColor: "#374151" },
  botonHover: { backgroundColor: "#4B5563" },
  desactivado: { opacity: 0.4 },
  porcentaje: { minWidth: 56, color: "#fff", textAlign: "center", fontVariant: ["tabular-nums"] },
  ayuda: { color: "#9CA3AF", fontSize: 12, textAlign: "center" },
});
