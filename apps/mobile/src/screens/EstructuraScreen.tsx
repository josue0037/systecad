import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Text, TouchableOpacity, View } from 'react-native';
import { ArrowLeft, BookOpen, Workflow } from 'lucide-react-native';
import { apiFetch } from '../lib/api';
import { useEstructuraStore } from '../store/estructura-store';
import CanvasScreen from '../topology-app/screens/CanvasScreen';
import { useCatalogStore } from '../topology-app/store/catalogStore';
import { useDataStore } from '../topology-app/store/dataStore';
import { useHistorial } from '../topology-app/store/historial';
import AvisosDiagrama, { type AvisoAgrupado } from '../topology-app/components/AvisosDiagrama';
import { fuentesPoeCompatibles, validarDiagrama, type FichaModelo } from '@compuzells/core';

type Removed = Record<'buildings' | 'containers' | 'deviceModels' | 'devices' | 'connections' | 'catalogs', Set<string>>;
const removedEmpty = (): Removed => ({ buildings: new Set(), containers: new Set(), deviceModels: new Set(), devices: new Set(), connections: new Set(), catalogs: new Set() });
const ids = (value: Record<string, unknown>) => new Set(Object.keys(value));

type Validaciones = Record<string, { nivel: 'OK' | 'AVISO' | 'BLOQUEO'; hallazgos: { nivel: 'AVISO' | 'BLOQUEO'; codigo?: string; mensaje: string; sugerencia?: string }[] }>;

/** Un aviso por mensaje y par de equipos (QA-06): sin repetir el mismo texto
 *  y diciendo a qué equipos afecta. */
function agruparAvisos(validaciones: Validaciones): AvisoAgrupado[] {
  const { connections, devices, deviceModels } = useDataStore.getState();
  const nombre = (deviceId: string) => {
    const m = deviceModels[devices[deviceId]?.modelId];
    return m?.model ? `${m.brand ?? ''} ${m.model}`.trim() : m?.name ?? 'Equipo';
  };
  const vistos = new Map<string, AvisoAgrupado>();
  for (const [conexionId, resultado] of Object.entries(validaciones)) {
    const c = connections[conexionId];
    const equipos = c ? `${nombre(c.sourceDeviceId)} ↔ ${nombre(c.targetDeviceId)}` : 'Conexión';
    for (const h of resultado.hallazgos) {
      const pareja = c ? [c.sourceDeviceId, c.targetDeviceId].sort().join('|') : conexionId;
      const clave = `${pareja}|${h.codigo ?? h.mensaje}`;
      const mensaje = h.sugerencia ? `${h.mensaje} ${h.sugerencia}` : h.mensaje;
      if (!vistos.has(clave)) vistos.set(clave, { equipos, nivel: h.nivel, mensaje, codigo: h.codigo });
    }
  }
  return [...vistos.values()].sort((a, b) => (a.nivel === b.nivel ? 0 : a.nivel === 'BLOQUEO' ? -1 : 1));
}
const diff = (before: Record<string, unknown>, after: Record<string, unknown>) => [...ids(before)].filter((id) => !ids(after).has(id));

/**
 * Adaptador de topology-app para Compuzells. topology-app conserva sus stores
 * de interacción síncrona; este borde hidrata desde NestJS y sincroniza cada
 * cambio con tombstones explícitos para evitar borrados por payload parcial.
 */
export function EstructuraScreen({ onVolver, onIrCatalogo }: { onVolver: () => void; onIrCatalogo?: () => void }) {
  const nodo = useEstructuraStore((s) => s.nodo);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [avisoGuardado, setAvisoGuardado] = useState<string | null>(null);
  const [guiaPoe, setGuiaPoe] = useState<string | null>(null);
  const [avisos, setAvisos] = useState<AvisoAgrupado[]>([]);
  const hydrated = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const removed = useRef<Removed>(removedEmpty());

  useEffect(() => {
    if (!nodo) return;
    let active = true;
    let saving = false;
    let rerun = false;
    const fichasPedidas = new Set<string>();
    const actualizarAvisos = () => {
      const data = useDataStore.getState();
      const fichas = useCatalogStore.getState().fichas;
      const devices = Object.values(data.devices).filter(d => fichas[d.modelId]);
      const conexiones = Object.values(data.connections).filter(c =>
        fichas[data.devices[c.sourceDeviceId]?.modelId] && fichas[data.devices[c.targetDeviceId]?.modelId] && c.sourcePort && c.targetPort);
      const resultados = validarDiagrama(Object.values(fichas), devices.map(d => ({ id: d.id, modeloId: fichas[d.modelId].id,
        ajustes: d.ajustes })), conexiones.map(c => ({ id: c.id, desde: c.sourceDeviceId, puertoDesde: c.sourcePort!,
        hacia: c.targetDeviceId, puertoHacia: c.targetPort! })), {});
      if (active) setAvisos(agruparAvisos(Object.fromEntries(resultados)));
    };
    const cargarFichas = async (devices: Record<string, { modelId: string }>) => {
      const nuevos = [...new Set(Object.values(devices).map(d => d.modelId))].filter(id => !fichasPedidas.has(id));
      if (!nuevos.length) return;
      nuevos.forEach(id => fichasPedidas.add(id));
      try {
        const fichas = await apiFetch<Record<string, FichaModelo>>(`/catalogo-general/fichas?modelos=${nuevos.map(encodeURIComponent).join(',')}`);
        if (active) useCatalogStore.getState().agregarFichas(fichas);
      } catch (cause) {
        nuevos.forEach(id => fichasPedidas.delete(id));
        if (active) setError((cause as { message?: string })?.message ?? 'No se pudieron cargar las fichas');
      }
    };

    const payload = () => {
      const state = useDataStore.getState();
      const catalogs = useCatalogStore.getState();
      return {
        diagram: state.diagram,
        buildings: state.buildings,
        containers: state.containers,
        deviceModels: {}, // el catálogo global es autoritativo; no reenviar fotos base64 en cada guardado
        devices: state.devices,
        connections: state.connections,
        catalogs: {
          containerTypes: catalogs.containerTypes,
          classifications: catalogs.classifications,
          deviceTypesByClassification: catalogs.deviceTypesByClassification,
          configFieldKeys: catalogs.configFieldKeys,
          cableTypes: catalogs.cableTypes,
          protocols: catalogs.protocols,
          portTypes: catalogs.portTypes,
        },
        removed: Object.fromEntries(Object.entries(removed.current).map(([key, value]) => [key, [...value]])),
      };
    };

    const save = async () => {
      if (!active || !hydrated.current) return;
      if (saving) { rerun = true; return; }
      saving = true;
      const sent = payload();
      try {
        const response = await apiFetch<{ validaciones?: Record<string, { nivel: 'OK' | 'AVISO' | 'BLOQUEO'; hallazgos: { nivel: 'AVISO' | 'BLOQUEO'; mensaje: string }[] }>; cablesDescartados?: string[] }>(
          `/topologia/${nodo.id}`, { method: 'PUT', body: JSON.stringify(sent) });
        if (active) actualizarAvisos();
        if (active && response.cablesDescartados?.length) {
          const descartados = new Set(response.cablesDescartados);
          useDataStore.setState(state => ({ connections: Object.fromEntries(
            Object.entries(state.connections).filter(([id]) => !descartados.has(id))) }));
          setAvisoGuardado(`Se quitaron ${descartados.size} cable(s) con un extremo inexistente. Revisa la topología antes de continuar.`);
        }
        for (const [kind, values] of Object.entries(sent.removed)) values.forEach((id) => removed.current[kind as keyof Removed].delete(id));
        if (active) setError(null);
      } catch (e) {
        if (active) setError((e as { message?: string })?.message ?? 'No se pudo guardar la topología');
      } finally {
        saving = false;
        if (rerun) { rerun = false; void save(); }
      }
    };

    const schedule = () => {
      if (!hydrated.current) return;
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void save(), 450);
    };

    const unsubscribeData = useDataStore.subscribe((next, previous) => {
      (['buildings', 'containers', 'deviceModels', 'devices', 'connections'] as const).forEach((kind) => {
        diff(previous[kind], next[kind]).forEach((id) => removed.current[kind].add(id));
        // un elemento que vuelve (p. ej. al deshacer un borrado) ya no debe borrarse en la API
        diff(next[kind], previous[kind]).forEach((id) => removed.current[kind].delete(id));
      });
      schedule();
      if (hydrated.current) actualizarAvisos();
      if (hydrated.current && next.devices !== previous.devices) void cargarFichas(next.devices);
    });
    const unsubscribeCatalog = useCatalogStore.subscribe((next, previous) => {
      if (next.containerTypes !== previous.containerTypes || next.classifications !== previous.classifications ||
          next.deviceTypesByClassification !== previous.deviceTypesByClassification ||
          next.configFieldKeys !== previous.configFieldKeys || next.cableTypes !== previous.cableTypes ||
          next.protocols !== previous.protocols || next.portTypes !== previous.portTypes) schedule();
      if (hydrated.current && next.fichas !== previous.fichas) actualizarAvisos();
    });

    void apiFetch<any>(`/topologia/${nodo.id}`)
      .then((snapshot) => {
        if (!active) return;
        useDataStore.setState({
          diagram: snapshot.diagram,
          buildings: snapshot.buildings,
          containers: snapshot.containers,
          deviceModels: snapshot.deviceModels,
          devices: snapshot.devices,
          connections: snapshot.connections,
        });
        useHistorial.getState().reiniciar();
        useCatalogStore.setState(snapshot.catalogs);
        useCatalogStore.setState({ fichas: {} });
        void cargarFichas(snapshot.devices);
        removed.current = removedEmpty();
        setAvisoGuardado(null);
        hydrated.current = true;
        actualizarAvisos();
        setLoading(false);
      })
      .catch((e) => {
        if (!active) return;
        setError((e as { message?: string })?.message ?? 'No se pudo cargar la topología');
        setLoading(false);
      });

    return () => {
      active = false;
      hydrated.current = false;
      unsubscribeData();
      unsubscribeCatalog();
      if (timer.current) clearTimeout(timer.current);
    };
  }, [nodo?.id]);

  const verCompatibles = async () => {
    const modelos = Object.values(useDataStore.getState().deviceModels).filter(m => m.mvp).map(m => m.id);
    try {
      const fichas = await apiFetch<Record<string, FichaModelo>>(`/catalogo-general/fichas?modelos=${modelos.map(encodeURIComponent).join(',')}`);
      const disponibles48 = fuentesPoeCompatibles(Object.values(fichas), 48);
      const disponibles56 = fuentesPoeCompatibles(Object.values(fichas), 56);
      const fuente48 = disponibles48.length ? `Fuentes PoE de 48 V declaradas: ${disponibles48.map(f => `${f.marca ?? ''} ${f.modelo}`).join(', ')}.`
        : 'El catálogo accesible no tiene una fuente PoE de 48 V declarada.';
      setGuiaPoe(`Para llevar 12 V a PoE de 48–56 V necesitas una fuente o elevador compatible. ${fuente48} ${disponibles56.length ? 'Revisa el voltaje de las fuentes de 56 V.' : 'No hay una fuente de 56 V declarada.'} El RBGPoE es pasivo: entrega el voltaje de entrada y no eleva 12 V.`);
    } catch (cause) {
      setGuiaPoe((cause as { message?: string })?.message ?? 'No se pudo consultar el catálogo PoE.');
    }
  };

  if (!nodo) return null;
  if (loading) return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator /><Text>Cargando topología…</Text></View>;

  return (
    <View style={{ flex: 1, minHeight: 0 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, padding: 8, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#E5E7EB' }}>
        <TouchableOpacity onPress={onVolver} style={{ padding: 8, flexDirection: 'row', alignItems: 'center', gap: 4 }}><ArrowLeft size={16} color="#2563EB" /><Text style={{ color: '#2563EB', fontWeight: '700' }}>Nodos</Text></TouchableOpacity>
        <Text style={{ flex: 1, fontWeight: '800', color: '#111827' }}>{nodo.nombreNodo}</Text>
      </View>
      {error ? <Text style={{ color: '#B91C1C', backgroundColor: '#FEE2E2', padding: 8 }}>{error}</Text> : null}
      {avisoGuardado ? <Text style={{ color: '#92400E', backgroundColor: '#FEF3C7', padding: 8 }}>{avisoGuardado}</Text> : null}
      <AvisosDiagrama avisos={avisos} onVerCompatibles={() => void verCompatibles()} />
      {guiaPoe && <TouchableOpacity onPress={() => setGuiaPoe(null)} style={{ padding: 8, backgroundColor: '#EFF6FF' }}>
        <Text style={{ color: '#1E3A8A' }}>{guiaPoe}  Cerrar</Text>
      </TouchableOpacity>}
      <View style={{ flex: 1 }}><CanvasScreen onIrCatalogo={onIrCatalogo} onVerCompatibles={() => void verCompatibles()} /></View>
    </View>
  );
}
