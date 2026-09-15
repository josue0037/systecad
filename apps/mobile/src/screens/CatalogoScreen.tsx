import React, { useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { colors, radius, shadow, spacing } from '../theme';
import {
  Btn,
  Card,
  DataTable,
  EmptyState,
  ErrorHint,
  Field,
  Loader,
  ModalForm,
  PageHeader,
  SelectPills,
  TableRow,
} from '../components/ui';
import { etiqueta } from '../lib/labels';
import { capasColor, estadoColor } from '../theme';
import { useCatalogo, useCatalogoMutations, CatalogoItem } from '../api/resources';
import { TIPOS_POR_CAPA, CAPAS_ORDEN } from '../lib/labels';
import { confirmar } from '../lib/confirm';

const INITIAL_FORM = {
  nombreModelo: '',
  marca: '',
  modelo: '',
  tipoDispositivo: 'SWITCH' as string,
  clasificacion: 'RED_ACTIVA' as string,
  descripcion: '',
  alimentacionElectrica: '',
  caracteristicas: '',
  urlManualPdf: '',
};

export function CatalogoScreen() {
  const [clasificacion, setClasificacion] = useState<string | null>(null);
  const [buscar, setBuscar] = useState('');
  const [modalVisible, setModalVisible] = useState(false);
  const [editing, setEditing] = useState<CatalogoItem | null>(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [formError, setFormError] = useState<string | null>(null);

  const { data, isLoading, error } = useCatalogo({
    clasificacion: clasificacion ?? undefined,
    buscar: buscar || undefined,
  });
  const { crear, actualizar, eliminar } = useCatalogoMutations();

  const tiposDisponibles = clasificacion
    ? (TIPOS_POR_CAPA[clasificacion] ?? TIPOS_POR_CAPA.OTRO)
    : [
        ...TIPOS_POR_CAPA.ENERGIA,
        ...TIPOS_POR_CAPA.RED_ACTIVA,
        ...TIPOS_POR_CAPA.RADIO_RF,
        ...TIPOS_POR_CAPA.CABLEADO_PASIVO,
        ...TIPOS_POR_CAPA.PROTECCION,
        ...TIPOS_POR_CAPA.INFRAESTRUCTURA,
      ];

  const openCrear = () => {
    setEditing(null);
    setForm(INITIAL_FORM);
    setFormError(null);
    setModalVisible(true);
  };

  const openEditar = (item: CatalogoItem) => {
    setEditing(item);
    setForm({
      nombreModelo: item.nombreModelo,
      marca: item.marca ?? '',
      modelo: item.modelo ?? '',
      tipoDispositivo: item.tipoDispositivo,
      clasificacion: item.clasificacion,
      descripcion: item.descripcion ?? '',
      alimentacionElectrica: item.alimentacionElectrica ?? '',
      caracteristicas: item.caracteristicas
        ? JSON.stringify(item.caracteristicas, null, 2)
        : '',
      urlManualPdf: item.urlManualPdf ?? '',
    });
    setFormError(null);
    setModalVisible(true);
  };

  const guardar = async () => {
    setFormError(null);
    let caractParsed: Record<string, unknown> | undefined;
    if (form.caracteristicas.trim()) {
      try {
        caractParsed = JSON.parse(form.caracteristicas);
      } catch {
        setFormError('Características: JSON inválido');
        return;
      }
    }
    const payload = {
      nombreModelo: form.nombreModelo,
      marca: form.marca || undefined,
      modelo: form.modelo || undefined,
      tipoDispositivo: form.tipoDispositivo,
      clasificacion: form.clasificacion,
      descripcion: form.descripcion || undefined,
      alimentacionElectrica: form.alimentacionElectrica || undefined,
      urlManualPdf: form.urlManualPdf || undefined,
      caracteristicas: caractParsed ?? undefined,
    };
    try {
      if (editing) {
        await actualizar.mutateAsync({ id: editing.id, data: payload });
      } else {
        await crear.mutateAsync(payload);
      }
      setModalVisible(false);
    } catch (e) {
      setFormError(
        e instanceof Error ? e.message : 'Error al guardar',
      );
    }
  };

  const confirmarEliminar = (item: CatalogoItem) => {
    if (!confirmar(`¿Eliminar "${item.nombreModelo}" del catálogo?`)) return;
    eliminar.mutate(item.id);
  };

  return (
    <ScrollView>
      <PageHeader
        title="Catálogo de equipos"
        subtitle="Equipos disponibles para asignar a nodos"
        actions={<Btn label="+ Nuevo equipo" onPress={openCrear} />}
      />

      {/* Filtros */}
      <View style={styles.filtrosRow}>
        <View style={styles.filtrosLeft}>
          <SelectPills
            options={CAPAS_ORDEN}
            value={clasificacion as any}
            onChange={(v) => setClasificacion(v === clasificacion ? null : v)}
          />
        </View>
        <TextInput
          style={styles.searchInput}
          placeholder="Buscar por modelo…"
          placeholderTextColor={colors.textMuted}
          value={buscar}
          onChangeText={setBuscar}
        />
      </View>

      {error ? <ErrorHint mensaje={error.message} /> : null}
      {isLoading ? (
        <Loader />
      ) : (
        <DataTable columnas={['Modelo', 'Marca', 'Tipo', 'Clasificación', 'Acciones']}>
          {(data ?? []).map((item) => (
            <TableRow
              key={item.id}
              columnaW={['30%', '15%', '18%', '22%', '15%']}
              onPress={() => openEditar(item)}
            >
              <Text style={styles.cellBold}>{item.nombreModelo}</Text>
              <Text>{item.marca ?? '—'}</Text>
              <Text>{etiqueta(item.tipoDispositivo)}</Text>
              <View
                style={[
                  styles.cellBadge,
                  { backgroundColor: `${capasColor[item.clasificacion] ?? '#00000018'}20` },
                ]}
              >
                <Text
                  style={{
                    color: capasColor[item.clasificacion] ?? colors.textMuted,
                    fontSize: 12,
                    fontWeight: '600',
                  }}
                >
                  {etiqueta(item.clasificacion)}
                </Text>
              </View>
              <View style={styles.actions}>
                <Btn label="✏️" variant="ghost" onPress={() => openEditar(item)} />
                <Btn
                  label="🗑️"
                  variant="ghost"
                  onPress={() => confirmarEliminar(item)}
                />
              </View>
            </TableRow>
          ))}
        </DataTable>
      )}

      {/* Modal crear/editar */}
      <ModalForm
        visible={modalVisible}
        onClose={() => setModalVisible(false)}
        title={editing ? 'Editar equipo' : 'Nuevo equipo'}
        width={640}
      >
        {formError ? <ErrorHint mensaje={formError} /> : null}

        <Field
          label="Nombre modelo *"
          value={form.nombreModelo}
          onChangeText={(v) => setForm({ ...form, nombreModelo: v })}
          placeholder="Ej. EdgeRouter X"
        />
        <View style={styles.formRow}>
          <Field
            label="Marca"
            value={form.marca}
            onChangeText={(v) => setForm({ ...form, marca: v })}
            placeholder="Ej. Ubiquiti"
            style={{ flex: 1 }}
          />
          <Field
            label="Modelo (SKU)"
            value={form.modelo}
            onChangeText={(v) => setForm({ ...form, modelo: v })}
            placeholder="Ej. ER-X-SFP"
            style={{ flex: 1 }}
          />
        </View>

        <SelectPills
          label="Clasificación *"
          options={CAPAS_ORDEN}
          value={form.clasificacion as any}
          onChange={(v) =>
            setForm({ ...form, clasificacion: v, tipoDispositivo: TIPOS_POR_CAPA[v][0] ?? 'OTRO' })
          }
        />
        <SelectPills
          label="Tipo de dispositivo *"
          options={tiposDisponibles}
          value={form.tipoDispositivo as any}
          onChange={(v) => setForm({ ...form, tipoDispositivo: v })}
        />

        <Field
          label="Descripción"
          value={form.descripcion}
          onChangeText={(v) => setForm({ ...form, descripcion: v })}
          placeholder="Descripción breve"
        />
        <Field
          label="Alimentación eléctrica"
          value={form.alimentacionElectrica}
          onChangeText={(v) => setForm({ ...form, alimentacionElectrica: v })}
          placeholder="Ej. 24V DC, PoE 802.3af"
        />
        <Field
          label="Manual (URL PDF)"
          value={form.urlManualPdf}
          onChangeText={(v) => setForm({ ...form, urlManualPdf: v })}
          placeholder="https://…"
        />
        <Field
          label="Características (JSON libre — puertos, ganancia, VA…)"
          value={form.caracteristicas}
          onChangeText={(v) => setForm({ ...form, caracteristicas: v })}
          placeholder='{"puertos": 8, "poe": true}'
          multiline
          numberOfLines={4}
          style={{ height: 100, textAlignVertical: 'top' }}
        />

        <View style={styles.formActions}>
          <Btn label="Cancelar" variant="ghost" onPress={() => setModalVisible(false)} />
          <Btn
            label={editing ? 'Guardar cambios' : 'Crear equipo'}
            onPress={guardar}
            loading={crear.isPending || actualizar.isPending}
          />
        </View>
      </ModalForm>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  filtrosRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.md,
    marginBottom: spacing.xl,
    flexWrap: 'wrap',
  },
  filtrosLeft: { flex: 1, minWidth: 250 },
  searchInput: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    fontSize: 14,
    backgroundColor: colors.surface,
    minWidth: 200,
  },
  cellBold: { fontWeight: '600', color: colors.text },
  cellBadge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6, alignSelf: 'flex-start' },
  actions: { flexDirection: 'row', gap: spacing.xs },
  formRow: { flexDirection: 'row', gap: spacing.md },
  formActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.sm, marginTop: spacing.xl },
});