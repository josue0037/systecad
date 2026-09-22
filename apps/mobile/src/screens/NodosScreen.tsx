import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Platform, ScrollView, TextInput, View } from 'react-native';
import { colors, radius, spacing, shadow } from '../theme';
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
} from '../components/ui';
import { estadoColor } from '../theme';
import { useNodos, useNodoMutations, useEnlaces, useEnlaceMutations, Nodo } from '../api/resources';
import { NodoMapa } from '../components/NodoMapa';
import { EnlaceOverlay } from '../components/EnlaceOverlay';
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
    setForm(INITIAL_FORM);
    setFormError(null);
    setModalVisible(true);
  };

  const openEditar = (nodo: Nodo) => {
    setEditing(nodo);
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
      <View style={styles.mapCard}>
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
      ) : (
        <DataTable
          columnas={['Nombre', 'IP', 'Estado', 'Altura (m)', 'Responsable', '']}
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
        {formError ? <ErrorHint mensaje={formError} /> : null}

        <Field
          label="Nombre del nodo *"
          value={form.nombreNodo}
          onChangeText={(v) => setForm({ ...form, nombreNodo: v })}
          placeholder="Ej. Torre Centro"
        />

        <View style={styles.formRow}>
          <Field
            label="Latitud *"
            value={form.latitud}
            onChangeText={(v) => setForm({ ...form, latitud: v })}
            placeholder="19.4326"
            inputMode="decimal"
            style={{ flex: 1 }}
          />
          <Field
            label="Longitud *"
            value={form.longitud}
            onChangeText={(v) => setForm({ ...form, longitud: v })}
            placeholder="-99.1332"
            inputMode="decimal"
            style={{ flex: 1 }}
          />
        </View>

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

        <View style={styles.formRow}>
          <Field
            label="IP gestión"
            value={form.direccionIp}
            onChangeText={(v) => setForm({ ...form, direccionIp: v })}
            placeholder="10.10.1.1"
            style={{ flex: 1 }}
          />
          <Field
            label="Altura (m)"
            value={form.alturaM}
            onChangeText={(v) => setForm({ ...form, alturaM: v })}
            placeholder="45"
            inputMode="decimal"
            style={{ flex: 1 }}
          />
        </View>

        <View style={styles.formRow}>
          <Field
            label="Potencia (dBm)"
            value={form.potenciaDbm}
            onChangeText={(v) => setForm({ ...form, potenciaDbm: v })}
            placeholder="23"
            inputMode="decimal"
            style={{ flex: 1 }}
          />
          <Field
            label="Frecuencia (GHz)"
            value={form.frecuenciaGhz}
            onChangeText={(v) => setForm({ ...form, frecuenciaGhz: v })}
            placeholder="5.8"
            inputMode="decimal"
            style={{ flex: 1 }}
          />
        </View>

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
    height: 340,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden' as const,
    marginBottom: spacing.xl,
    ...shadow,
  },
  formRow: { flexDirection: 'row' as const, gap: spacing.md },
  formActions: { flexDirection: 'row' as const, justifyContent: 'flex-end' as const, gap: spacing.sm, marginTop: spacing.xl },
};