import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { colors, radius, spacing } from '../theme';
import {
  Btn,
  DataTable,
  ErrorHint,
  Field,
  Loader,
  ModalForm,
  PageHeader,
  SelectPills,
  TableRow,
  Badge,
  ResponsiveRow,
} from '../components/ui';
import { useIsNarrow } from '../components/ui';
import { estadoColor } from '../theme';
import { useNodos, useNodoMutations, useEnlaces, useEnlaceMutations, Nodo } from '../api/resources';
import { NodoMapa } from '../components/NodoMapa';
import { EnlaceOverlay } from '../components/EnlaceOverlay';
import { ConexionesNodo } from '../components/ConexionesNodo';
import { confirmar } from '../lib/confirm';

const EstadoOperativo = ['OPERATIVO', 'MANTENIMIENTO', 'FALLA'] as const;

const INITIAL_FORM = {
  nombreNodo: '',
  latitud: '',
  longitud: '',
  direccionFisica: '',
  direccionIp: '',
  macAddress: '',
  potenciaDbm: '',
  frecuenciaGhz: '',
  estadoOperativo: 'OPERATIVO' as string,
  alturaM: '',
  accesoFisico: '',
  responsable: '',
};

export function NodosScreen({
  onEstructura,
}: {
  onEstructura?: (n: Nodo) => void;
}) {
  const [buscar, setBuscar] = useState('');
  const [modalVisible, setModalVisible] = useState(false);
  const [editing, setEditing] = useState<Nodo | null>(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [selectedNodo, setSelectedNodo] = useState<Nodo | null>(null);
  // Pestaña del modal de edición: General (campos) / Conexiones (flujos RF).
  const [pestana, setPestana] = useState<'general' | 'conexiones'>('general');
  const narrow = useIsNarrow(700);

  const { data: nodos, isLoading, error } = useNodos(buscar || undefined);
  const { data: enlaces } = useEnlaces();
  const { crear, actualizar, eliminar } = useNodoMutations();
  const { eliminar: eliminarEnlace } = useEnlaceMutations();
  // Enlace seleccionado al hacer clic en su línea del mapa (overlay RF-13).
  const [enlaceSelId, setEnlaceSelId] = useState<string | null>(null);
  const enlaceSel = (enlaces ?? []).find((e) => e.id === enlaceSelId) ?? null;

  // Escape cierra el overlay del enlace.
  useEffect(() => {
    if (!enlaceSel) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setEnlaceSelId(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [enlaceSel]);

  const eliminarEnlaceSel = (id: string) => {
    const e = (enlaces ?? []).find((x) => x.id === id);
    const nombre = e
      ? `${e.nodoOrigen?.nombreNodo ?? ''} ➜ ${e.nodoDestino?.nombreNodo ?? ''}`
      : 'enlace';
    if (!confirmar(`¿Eliminar el enlace ${nombre}?`)) return;
    eliminarEnlace.mutate(id);
    setEnlaceSelId(null);
  };
  // Memoizado: NodoMapa se reconstruye si onSelect es una closure nueva
  const handleSeleccionNodo = useCallback((n: Nodo) => openEditar(n), []);
  // centro memoizado: objeto literal nuevo por render cambiaría la dep del
  // effect del mapa y forzaría reconstruirlo (y las líneas de enlaces, con él)
  const centro = useMemo(
    () =>
      selectedNodo
        ? { lat: selectedNodo.latitud, lng: selectedNodo.longitud }
        : { lat: 19.4326, lng: -99.1332 },
    [selectedNodo],
  );

  const openCrear = () => {
    setEditing(null);
    setPestana('general');
    setForm(INITIAL_FORM);
    setFormError(null);
    setModalVisible(true);
  };

  const openEditar = (nodo: Nodo) => {
    setEditing(nodo);
    setPestana('general');
    setForm({
      nombreNodo: nodo.nombreNodo,
      latitud: String(nodo.latitud),
      longitud: String(nodo.longitud),
      direccionFisica: nodo.direccionFisica ?? '',
      direccionIp: nodo.direccionIp ?? '',
      macAddress: nodo.macAddress ?? '',
      potenciaDbm: nodo.potenciaDbm != null ? String(nodo.potenciaDbm) : '',
      frecuenciaGhz: nodo.frecuenciaGhz != null ? String(nodo.frecuenciaGhz) : '',
      estadoOperativo: nodo.estadoOperativo,
      alturaM: nodo.alturaM != null ? String(nodo.alturaM) : '',
      accesoFisico: nodo.accesoFisico ?? '',
      responsable: nodo.responsable ?? '',
    });
    setFormError(null);
    setModalVisible(true);
  };

  const guardar = async () => {
    if (!form.nombreNodo.trim()) {
      setFormError('El nombre del nodo es obligatorio');
      return;
    }
    const lat = parseFloat(form.latitud);
    const lng = parseFloat(form.longitud);
    if (Number.isNaN(lat) || Number.isNaN(lng)) {
      setFormError('Latitud y longitud deben ser números válidos');
      return;
    }
    const payload: Record<string, unknown> = {
      nombreNodo: form.nombreNodo.trim(),
      latitud: lat,
      longitud: lng,
      estadoOperativo: form.estadoOperativo,
    };
    if (form.direccionFisica) payload.direccionFisica = form.direccionFisica;
    if (form.direccionIp) payload.direccionIp = form.direccionIp;
    if (form.macAddress) payload.macAddress = form.macAddress;
    if (form.potenciaDbm) payload.potenciaDbm = parseFloat(form.potenciaDbm);
    if (form.frecuenciaGhz) payload.frecuenciaGhz = parseFloat(form.frecuenciaGhz);
    if (form.alturaM) payload.alturaM = parseFloat(form.alturaM);
    if (form.accesoFisico) payload.accesoFisico = form.accesoFisico;
    if (form.responsable) payload.responsable = form.responsable;

    try {
      if (editing) {
        await actualizar.mutateAsync({ id: editing.id, data: payload });
      } else {
        await crear.mutateAsync(payload);
      }
      setModalVisible(false);
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Error al guardar');
    }
  };

  const confirmarEliminar = (nodo: Nodo) => {
    if (!confirmar(`¿Eliminar nodo "${nodo.nombreNodo}"?`)) return;
    eliminar.mutate(nodo.id);
  };

  return (
    <ScrollView>
      <PageHeader
        title="Nodos y Mapa"
        subtitle="Torres y puntos de presencia registrados"
        actions={<Btn label="+ Nuevo nodo" onPress={openCrear} />}
      />

      {/* Mapa */}
      <View style={[styles.mapCard, { height: narrow ? 260 : 340 }]}>
        <NodoMapa
          nodos={nodos ?? []}
          enlaces={enlaces ?? []}
          onSelect={handleSeleccionNodo}
          onSelectEnlace={(e) => setEnlaceSelId(e.id)}
          centro={centro}
        />
      </View>

      {/* Overlay del enlace: qué torre emite, con qué dispositivo, hacia qué
          dispositivo y qué torre recibe (clic en la línea del mapa) */}
      {enlaceSel ? (
        <EnlaceOverlay
          enlace={enlaceSel}
          onCerrar={() => setEnlaceSelId(null)}
          onEliminar={eliminarEnlaceSel}
        />
      ) : null}

      {/* Búsqueda y tabla */}
      <View style={styles.filtrosRow}>
        <TextInput
          style={styles.searchInput}
          placeholder="Buscar nodo…"
          placeholderTextColor={colors.textMuted}
          value={buscar}
          onChangeText={setBuscar}
        />
      </View>

      {error ? <ErrorHint mensaje={error.message} /> : null}
      {isLoading ? (
        <Loader />
      ) : narrow ? (
        <View style={{ gap: 10 }}>
          {(nodos ?? []).map((nodo) => (
            <View key={nodo.id} style={{ backgroundColor: '#fff', borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 10, padding: 12, gap: 8 }}>
              <Text style={{ fontSize: 16, fontWeight: '700', color: colors.text }}>{nodo.nombreNodo}</Text>
              <Text style={{ color: colors.textMuted }}>{nodo.direccionIp ?? 'Sin IP'} · {nodo.estadoOperativo}</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                <Btn label="Topología" variant="ghost" onPress={() => onEstructura?.(nodo)} />
                <Btn label="Editar" variant="ghost" onPress={() => openEditar(nodo)} />
                <Btn label="Eliminar" variant="ghost" onPress={() => confirmarEliminar(nodo)} />
              </View>
            </View>
          ))}
        </View>
      ) : (
        <DataTable
          columnas={['Nombre', 'IP', 'Estado', 'Altura (m)', 'Responsable', '']}
          columnaW={['24%', '14%', '16%', '12%', '15%', '19%']}
        >
          {(nodos ?? []).map((nodo) => (
            <TableRow
              key={nodo.id}
              columnaW={['24%', '14%', '16%', '12%', '15%', '19%']}
              onPress={() => openEditar(nodo)}
            >
              <Badge valor={null} color={estadoColor[nodo.estadoOperativo]} text={nodo.nombreNodo} />
              <Badge valor={null} text={nodo.direccionIp ?? '—'} />
              <Badge valor={nodo.estadoOperativo} color={estadoColor[nodo.estadoOperativo]} />
              <Badge valor={null} text={nodo.alturaM != null ? `${nodo.alturaM}` : '—'} />
              <Badge valor={null} text={nodo.responsable ?? '—'} />
              <View style={{ flexDirection: 'row' }}>
                <Btn label="Topología" variant="ghost" onPress={() => onEstructura?.(nodo)} />
                <Btn label="Editar" variant="ghost" onPress={() => openEditar(nodo)} />
                <Btn label="Eliminar" variant="ghost" onPress={() => confirmarEliminar(nodo)} />
              </View>
            </TableRow>
          ))}
        </DataTable>
      )}

      {/* Modal crear/editar */}
      <ModalForm
        visible={modalVisible}
        onClose={() => setModalVisible(false)}
        title={editing ? 'Editar nodo' : 'Nuevo nodo'}
        width={600}
      >
        {editing ? (
          <View style={styles.tabsRow}>
            {(['general', 'conexiones'] as const).map((p) => (
              <Pressable
                key={p}
                onPress={() => setPestana(p)}
                style={[styles.tab, pestana === p && styles.tabActivo]}
              >
                <Text style={[styles.tabText, pestana === p && styles.tabTextActivo]}>
                  {p === 'general' ? 'General' : 'Conexiones'}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        {pestana === 'general' ? (
          <>
        {formError ? <ErrorHint mensaje={formError} /> : null}

        <Field
          label="Nombre del nodo *"
          value={form.nombreNodo}
          onChangeText={(v) => setForm({ ...form, nombreNodo: v })}
          placeholder="Ej. Torre Centro"
        />

        <ResponsiveRow>
          <Field
            label="Latitud *"
            value={form.latitud}
            onChangeText={(v) => setForm({ ...form, latitud: v })}
            placeholder="19.4326"
            inputMode="decimal"
          />
          <Field
            label="Longitud *"
            value={form.longitud}
            onChangeText={(v) => setForm({ ...form, longitud: v })}
            placeholder="-99.1332"
            inputMode="decimal"
          />
        </ResponsiveRow>

        <Field
          label="Dirección / referencias"
          value={form.direccionFisica}
          onChangeText={(v) => setForm({ ...form, direccionFisica: v })}
          placeholder="Av. Juárez 66, Centro, CDMX"
        />

        <SelectPills
          label="Estado operativo"
          options={EstadoOperativo}
          value={form.estadoOperativo as any}
          onChange={(v) => setForm({ ...form, estadoOperativo: v })}
        />

        <ResponsiveRow>
          <Field
            label="IP gestión"
            value={form.direccionIp}
            onChangeText={(v) => setForm({ ...form, direccionIp: v })}
            placeholder="10.10.1.1"
          />
          <Field
            label="Altura (m)"
            value={form.alturaM}
            onChangeText={(v) => setForm({ ...form, alturaM: v })}
            placeholder="45"
            inputMode="decimal"
          />
        </ResponsiveRow>

        <ResponsiveRow>
          <Field
            label="Potencia (dBm)"
            value={form.potenciaDbm}
            onChangeText={(v) => setForm({ ...form, potenciaDbm: v })}
            placeholder="23"
            inputMode="decimal"
          />
          <Field
            label="Frecuencia (GHz)"
            value={form.frecuenciaGhz}
            onChangeText={(v) => setForm({ ...form, frecuenciaGhz: v })}
            placeholder="5.8"
            inputMode="decimal"
          />
        </ResponsiveRow>

        <Field
          label="MAC address"
          value={form.macAddress}
          onChangeText={(v) => setForm({ ...form, macAddress: v })}
          placeholder="00:11:22:33:44:55"
        />
        <Field
          label="Responsable del sitio"
          value={form.responsable}
          onChangeText={(v) => setForm({ ...form, responsable: v })}
          placeholder="Juan Pérez"
        />
        <Field
          label="Acceso físico"
          value={form.accesoFisico}
          onChangeText={(v) => setForm({ ...form, accesoFisico: v })}
          placeholder="Azotea del edificio. Escalera de caracol."
          multiline
          numberOfLines={3}
          style={{ height: 72, textAlignVertical: 'top' }}
        />

        <View style={styles.formActions}>
          <Btn label="Cancelar" variant="ghost" onPress={() => setModalVisible(false)} />
          <Btn
            label={editing ? 'Guardar cambios' : 'Crear nodo'}
            onPress={guardar}
            loading={crear.isPending || actualizar.isPending}
          />
        </View>
          </>
        ) : editing ? (
          <ConexionesNodo nodoId={editing.id} nodoNombre={editing.nombreNodo} />
        ) : null}
      </ModalForm>
    </ScrollView>
  );
}

const styles = {
  filtrosRow: { marginBottom: spacing.xl },
  searchInput: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    fontSize: 14,
    backgroundColor: colors.surface,
    minWidth: 200,
    maxWidth: 320,
  },
  mapCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden' as const,
    marginBottom: spacing.xl,
  },
  formActions: { flexDirection: 'row' as const, justifyContent: 'flex-end' as const, gap: spacing.sm, marginTop: spacing.xl },
  tabsRow: { flexDirection: 'row' as const, gap: spacing.sm, marginBottom: spacing.xl },
  tab: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  tabActivo: { backgroundColor: colors.primary, borderColor: colors.primary },
  tabText: { fontSize: 13, color: colors.text },
  tabTextActivo: { color: colors.white, fontWeight: '600' as const },
};
