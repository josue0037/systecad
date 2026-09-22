import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Text, TouchableOpacity, View } from 'react-native';
import { ArrowLeft, BookOpen, Workflow } from 'lucide-react-native';
import { apiFetch } from '../lib/api';
import { useEstructuraStore } from '../store/estructura-store';
import CanvasScreen from '../topology-app/screens/CanvasScreen';
import CatalogScreen from '../topology-app/screens/CatalogScreen';
import { useCatalogStore } from '../topology-app/store/catalogStore';
import { useDataStore } from '../topology-app/store/dataStore';

type Removed = Record<'buildings' | 'containers' | 'deviceModels' | 'devices' | 'connections' | 'catalogs', Set<string>>;
const removedEmpty = (): Removed => ({ buildings: new Set(), containers: new Set(), deviceModels: new Set(), devices: new Set(), connections: new Set(), catalogs: new Set() });
const ids = (value: Record<string, unknown>) => new Set(Object.keys(value));
const diff = (before: Record<string, unknown>, after: Record<string, unknown>) => [...ids(before)].filter((id) => !ids(after).has(id));

/**
 * Adaptador de topology-app para Compuzells. topology-app conserva sus stores
 * de interacción síncrona; este borde hidrata desde NestJS y sincroniza cada
 * cambio con tombstones explícitos para evitar borrados por payload parcial.
 */
export function EstructuraScreen({ onVolver }: { onVolver: () => void }) {
  const nodo = useEstructuraStore((s) => s.nodo);
  const [tab, setTab] = useState<'canvas' | 'catalog'>('canvas');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const hydrated = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const removed = useRef<Removed>(removedEmpty());

  useEffect(() => {
    if (!nodo) return;
    let active = true;
    let saving = false;
    let rerun = false;

    const payload = () => {
      const state = useDataStore.getState();
      const catalogs = useCatalogStore.getState();
      return {
        diagram: state.diagram,
        buildings: state.buildings,
        containers: state.containers,
        deviceModels: state.deviceModels,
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
        await apiFetch(`/topologia/${nodo.id}`, { method: 'PUT', body: JSON.stringify(sent) });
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
      });
      schedule();
    });
    const unsubscribeCatalog = useCatalogStore.subscribe(schedule);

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
        useCatalogStore.setState(snapshot.catalogs);
        removed.current = removedEmpty();
        hydrated.current = true;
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

  if (!nodo) return null;
  if (loading) return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator /><Text>Cargando topología…</Text></View>;

  return (
    <View style={{ flex: 1, minHeight: 720 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 8, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#E5E7EB' }}>
        <TouchableOpacity onPress={onVolver} style={{ padding: 8, flexDirection: 'row', alignItems: 'center', gap: 4 }}><ArrowLeft size={16} color="#2563EB" /><Text style={{ color: '#2563EB', fontWeight: '700' }}>Nodos</Text></TouchableOpacity>
        <Text style={{ flex: 1, fontWeight: '800', color: '#111827' }}>{nodo.nombreNodo}</Text>
        <TouchableOpacity onPress={() => setTab('canvas')} style={{ padding: 8, backgroundColor: tab === 'canvas' ? '#DBEAFE' : '#fff', borderRadius: 8, flexDirection: 'row', alignItems: 'center', gap: 5 }}><Workflow size={16} color="#2563EB" /><Text>Lienzo</Text></TouchableOpacity>
        <TouchableOpacity onPress={() => setTab('catalog')} style={{ padding: 8, backgroundColor: tab === 'catalog' ? '#DBEAFE' : '#fff', borderRadius: 8, flexDirection: 'row', alignItems: 'center', gap: 5 }}><BookOpen size={16} color="#2563EB" /><Text>Catálogo</Text></TouchableOpacity>
      </View>
      {error ? <Text style={{ color: '#B91C1C', backgroundColor: '#FEE2E2', padding: 8 }}>{error}</Text> : null}
      <View style={{ flex: 1 }}>{tab === 'canvas' ? <CanvasScreen /> : <CatalogScreen />}</View>
    </View>
  );
}
