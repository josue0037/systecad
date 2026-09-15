import React, { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { colors, spacing } from '../theme';
import {
  Btn,
  Badge,
  DataTable,
  ErrorHint,
  Field,
  Loader,
  ModalForm,
  PageHeader,
  SelectPills,
  TableRow,
} from '../components/ui';
import { AutoSelect } from '../components/AutoSelect';
import { estadoColor } from '../theme';
import {
  useNodos,
  useUsuarios,
  useReportes,
  useReporteMutations,
  Reporte,
  NodoRef,
  Usuario,
} from '../api/resources';
import { useAuthStore } from '../store/auth-store';

const TipoReporte = ['FALLO', 'VISITA', 'REPARACION', 'MANTENIMIENTO'] as const;
const EstadoReporte = ['EN_REVISION', 'PENDIENTE', 'VALIDADA', 'RECHAZADA', 'TERMINADA'] as const;

const INITIAL_FORM = {
  tipoReporte: 'FALLO' as string,
  asunto: '',
  clasificacionDispositivo: '',
  observaciones: '',
  fechaAtencion: '',
  horaAtencion: '',
  estadoReporte: 'EN_REVISION' as string,
};

export function ReportesScreen() {
  const me = useAuthStore((s) => s.user);
  const [modalVisible, setModalVisible] = useState(false);
  const [editing, setEditing] = useState<Reporte | null>(null);
  const [nodoSel, setNodoSel] = useState<NodoRef | null>(null);
  const [tecnicoSel, setTecnicoSel] = useState<Usuario | null>(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [formError, setFormError] = useState<string | null>(null);

  const { data: reportes, isLoading, error } = useReportes();
  const { data: nodos } = useNodos();
  const { data: usuarios } = useUsuarios();
  const { crear, actualizar } = useReporteMutations();
  const opcionesNodos: NodoRef[] = (nodos ?? []).map((n) => ({
    id: n.id,
    nombreNodo: n.nombreNodo,
  }));

  const tecnicos = (usuarios ?? []).filter(
    (u) => u.rol?.nombre === 'TECNICO_CAMPO',
  );

  const openCrear = () => {
    setEditing(null);
    setNodoSel(null);
    setTecnicoSel(null);
    setForm(INITIAL_FORM);
    setFormError(null);
    setModalVisible(true);
  };

  const openEditar = (r: Reporte) => {
    setEditing(r);
    setNodoSel(r.nodo ?? null);
    setTecnicoSel(null);
    setForm({
      tipoReporte: r.tipoReporte,
      asunto: r.asunto,
      clasificacionDispositivo: r.clasificacionDispositivo ?? '',
      observaciones: r.observaciones ?? '',
      fechaAtencion: r.fechaAtencion ? r.fechaAtencion.slice(0, 10) : '',
      horaAtencion: r.horaAtencion ? r.horaAtencion.slice(0, 5) : '',
      estadoReporte: r.estadoReporte,
    });
    setFormError(null);
    setModalVisible(true);
  };

  const guardar = async () => {
    if (!form.asunto.trim()) {
      setFormError('El asunto es obligatorio');
      return;
    }
    const payload: Record<string, unknown> = {
      nodoId: nodoSel?.id ?? undefined,
      tipoReporte: form.tipoReporte,
      asunto: form.asunto.trim(),
      estadoReporte: form.estadoReporte,
    };
    if (form.clasificacionDispositivo) payload.clasificacionDispositivo = form.clasificacionDispositivo;
    if (form.observaciones) payload.observaciones = form.observaciones;
    payload.fechaAtencion = form.fechaAtencion || undefined;
    payload.horaAtencion = form.horaAtencion
      ? `${form.horaAtencion}:00`
      : undefined;
    if (tecnicoSel) payload.tecnicoId = tecnicoSel.id;
    if (!editing) payload.creadoPorId = me?.id;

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

  return (
    <ScrollView>
      <PageHeader
        title="Reportes"
        subtitle="Incidencias, visitas y mantenimiento"
        actions={<Btn label="+ Nuevo reporte" onPress={openCrear} />}
      />

      {error ? <ErrorHint mensaje={error.message} /> : null}
      {isLoading ? (
        <Loader />
      ) : (
        <DataTable columnas={['Asunto', 'Nodo', 'Tipo', 'Fecha', 'Estado']}>
          {(reportes ?? []).map((r) => (
            <TableRow
              key={r.id}
              columnaW={['30%', '18%', '14%', '16%', '22%']}
              onPress={() => openEditar(r)}
            >
              <Text style={{ fontWeight: '600' }}>{r.asunto}</Text>
              <Text>{r.nodo?.nombreNodo ?? '—'}</Text>
              <Badge valor={r.tipoReporte} />
              <Text>{r.fechaAtencion ? r.fechaAtencion.slice(0, 10) : '—'}</Text>
              <Badge valor={r.estadoReporte} color={estadoColor[r.estadoReporte]} />
            </TableRow>
          ))}
        </DataTable>
      )}

      <ModalForm
        visible={modalVisible}
        onClose={() => setModalVisible(false)}
        title={editing ? 'Editar reporte' : 'Nuevo reporte'}
        width={620}
      >
        {formError ? <ErrorHint mensaje={formError} /> : null}

        <AutoSelect
          label="Nodo afectado"
          value={nodoSel}
          options={opcionesNodos}
          getLabel={(n) => n.nombreNodo}
          onSelect={setNodoSel}
        />

        <Field
          label="Asunto *"
          value={form.asunto}
          onChangeText={(v) => setForm({ ...form, asunto: v })}
          placeholder="Falla de enlace Torre Centro ↔ Norte"
        />

        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          <View style={{ flex: 1 }}>
            <SelectPills
              label="Tipo"
              options={TipoReporte}
              value={form.tipoReporte as any}
              onChange={(v) => setForm({ ...form, tipoReporte: v })}
            />
          </View>
          <View style={{ flex: 1 }}>
            <SelectPills
              label="Estado"
              options={EstadoReporte}
              value={form.estadoReporte as any}
              onChange={(v) => setForm({ ...form, estadoReporte: v })}
            />
          </View>
        </View>

        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          <Field
            label="Clasificación del dispositivo"
            value={form.clasificacionDispositivo}
            onChangeText={(v) => setForm({ ...form, clasificacionDispositivo: v })}
            placeholder="Radio de enlace 5 GHz"
            style={{ flex: 1 }}
          />
          <Field
            label="Fecha de atención"
            value={form.fechaAtencion}
            onChangeText={(v) => setForm({ ...form, fechaAtencion: v })}
            placeholder="2026-09-16"
            style={{ flex: 1 }}
          />
        </View>

        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          <Field
            label="Hora de atención (HH:MM)"
            value={form.horaAtencion}
            onChangeText={(v) => setForm({ ...form, horaAtencion: v })}
            placeholder="08:30"
            style={{ flex: 1 }}
          />
          <View style={{ flex: 1 }}>
            {tecnicos.length > 0 ? (
              <AutoSelect
                label="Técnico asignado"
                value={tecnicoSel}
                options={tecnicos}
                getLabel={(u) => u.nombre}
                onSelect={setTecnicoSel}
              />
            ) : (
              <Field
                label="Técnico asignado (sin técnicos aún)"
                value=""
                onChangeText={() => {}}
                editable={false}
              />
            )}
          </View>
        </View>

        <Field
          label="Observaciones"
          value={form.observaciones}
          onChangeText={(v) => setForm({ ...form, observaciones: v })}
          placeholder="Detalle técnico de la visita…"
          multiline
          numberOfLines={4}
          style={{ height: 100, textAlignVertical: 'top' }}
        />

        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.sm, marginTop: spacing.lg }}>
          <Btn label="Cancelar" variant="ghost" onPress={() => setModalVisible(false)} />
          <Btn
            label={editing ? 'Guardar cambios' : 'Crear reporte'}
            onPress={guardar}
            loading={crear.isPending || actualizar.isPending}
          />
        </View>
      </ModalForm>
    </ScrollView>
  );
}