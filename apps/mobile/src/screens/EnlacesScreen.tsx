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
  useEnlaces,
  useEnlaceMutations,
  Enlace,
  NodoRef,
} from '../api/resources';
import { confirmar } from '../lib/confirm';

const TipoMedio = ['RADIOENLACE_RF', 'FIBRA_OPTICA'] as const;
const EstadoEnlace = ['ACTIVO', 'INACTIVO', 'DEGRADADO', 'CAIDO'] as const;

const INITIAL_FORM = {
  equipoEmisor: '',
  equipoReceptor: '',
  tipoMedio: 'RADIOENLACE_RF' as string,
  estadoEnlace: 'ACTIVO' as string,
  frecuenciaGhz: '',
  distanciaKm: '',
  gananciaTxDb: '',
  gananciaRxDb: '',
  perdidaDb: '',
};

export function EnlacesScreen() {
  const [modalVisible, setModalVisible] = useState(false);
  const [editing, setEditing] = useState<Enlace | null>(null);
  const [origenSel, setOrigenSel] = useState<NodoRef | null>(null);
  const [destinoSel, setDestinoSel] = useState<NodoRef | null>(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [formError, setFormError] = useState<string | null>(null);

  const { data: enlaces, isLoading, error } = useEnlaces();
  const { data: nodos } = useNodos();
  const { crear, actualizar, eliminar } = useEnlaceMutations();
  const opcionesNodos: NodoRef[] = (nodos ?? []).map((n) => ({
    id: n.id,
    nombreNodo: n.nombreNodo,
  }));

  const openCrear = () => {
    setEditing(null);
    setOrigenSel(null);
    setDestinoSel(null);
    setForm(INITIAL_FORM);
    setFormError(null);
    setModalVisible(true);
  };

  const openEditar = (enlace: Enlace) => {
    setEditing(enlace);
    setOrigenSel(enlace.nodoOrigen ?? null);
    setDestinoSel(enlace.nodoDestino ?? null);
    setForm({
      equipoEmisor: enlace.equipoEmisor ?? '',
      equipoReceptor: enlace.equipoReceptor ?? '',
      tipoMedio: enlace.tipoMedio,
      estadoEnlace: enlace.estadoEnlace,
      frecuenciaGhz: enlace.frecuenciaGhz != null ? String(enlace.frecuenciaGhz) : '',
      distanciaKm: enlace.distanciaKm != null ? String(enlace.distanciaKm) : '',
      gananciaTxDb: enlace.gananciaTxDb != null ? String(enlace.gananciaTxDb) : '',
      gananciaRxDb: enlace.gananciaRxDb != null ? String(enlace.gananciaRxDb) : '',
      perdidaDb: enlace.perdidaDb != null ? String(enlace.perdidaDb) : '',
    });
    setFormError(null);
    setModalVisible(true);
  };

  const guardar = async () => {
    if (!origenSel || !destinoSel) {
      setFormError('Selecciona nodo origen y destino');
      return;
    }
    if (origenSel.id === destinoSel.id) {
      setFormError('El nodo de origen y destino deben ser distintos');
      return;
    }
    const payload: Record<string, unknown> = {
      nodoOrigenId: origenSel.id,
      nodoDestinoId: destinoSel.id,
      tipoMedio: form.tipoMedio,
      estadoEnlace: form.estadoEnlace,
    };
    if (form.equipoEmisor) payload.equipoEmisor = form.equipoEmisor;
    if (form.equipoReceptor) payload.equipoReceptor = form.equipoReceptor;
    const num = (v: string) => (v ? parseFloat(v) : undefined);
    payload.frecuenciaGhz = num(form.frecuenciaGhz);
    payload.distanciaKm = num(form.distanciaKm);
    payload.gananciaTxDb = num(form.gananciaTxDb);
    payload.gananciaRxDb = num(form.gananciaRxDb);
    payload.perdidaDb = num(form.perdidaDb);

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

  const confirmarEliminar = (enlace: Enlace) => {
    if (!confirmar(`¿Eliminar enlace a ${enlace.nodoDestino?.nombreNodo ?? ''}?`)) return;
    eliminar.mutate(enlace.id);
  };

  return (
    <ScrollView>
      <PageHeader
        title="Enlaces RF"
        subtitle="Radioenlaces y fibra entre nodos"
        actions={<Btn label="+ Nuevo enlace" onPress={openCrear} />}
      />

      {error ? <ErrorHint mensaje={error.message} /> : null}
      {isLoading ? (
        <Loader />
      ) : (
        <DataTable columnas={['Origen', 'Destino', 'Medio', 'Frec.', 'Distancia', 'Estado']}>
          {(enlaces ?? []).map((e) => (
            <TableRow
              key={e.id}
              columnaW={['20%', '20%', '14%', '12%', '14%', '20%']}
              onPress={() => openEditar(e)}
            >
              <Text style={{ fontWeight: '600' }}>{e.nodoOrigen?.nombreNodo ?? '—'}</Text>
              <Text style={{ fontWeight: '600' }}>{e.nodoDestino?.nombreNodo ?? '—'}</Text>
              <Badge valor={e.tipoMedio} />
              <Text>{e.frecuenciaGhz != null ? `${e.frecuenciaGhz} GHz` : '—'}</Text>
              <Text>{e.distanciaKm != null ? `${e.distanciaKm} km` : '—'}</Text>
              <Badge valor={e.estadoEnlace} color={estadoColor[e.estadoEnlace]} />
            </TableRow>
          ))}
        </DataTable>
      )}

      <ModalForm
        visible={modalVisible}
        onClose={() => setModalVisible(false)}
        title="Nuevo enlace"
        width={620}
      >
        {formError ? <ErrorHint mensaje={formError} /> : null}

        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          <View style={{ flex: 1 }}>
            <AutoSelect
              label="Nodo origen"
              value={origenSel}
              options={opcionesNodos}
              getLabel={(n) => n.nombreNodo}
              onSelect={setOrigenSel}
            />
          </View>
          <View style={{ flex: 1 }}>
            <AutoSelect
              label="Nodo destino"
              value={destinoSel}
              options={opcionesNodos}
              getLabel={(n) => n.nombreNodo}
              onSelect={setDestinoSel}
            />
          </View>
        </View>

        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          <Field
            label="Equipo emisor"
            value={form.equipoEmisor}
            onChangeText={(v) => setForm({ ...form, equipoEmisor: v })}
            placeholder="PowerBeam 5AC (TX)"
            style={{ flex: 1 }}
          />
          <Field
            label="Equipo receptor"
            value={form.equipoReceptor}
            onChangeText={(v) => setForm({ ...form, equipoReceptor: v })}
            placeholder="PowerBeam 5AC (RX)"
            style={{ flex: 1 }}
          />
        </View>

        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          <View style={{ flex: 1 }}>
            <SelectPills
              label="Medio"
              options={TipoMedio}
              value={form.tipoMedio as any}
              onChange={(v) => setForm({ ...form, tipoMedio: v })}
            />
          </View>
          <View style={{ flex: 1 }}>
            <SelectPills
              label="Estado"
              options={EstadoEnlace}
              value={form.estadoEnlace as any}
              onChange={(v) => setForm({ ...form, estadoEnlace: v })}
            />
          </View>
        </View>

        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          <Field
            label="Frecuencia (GHz)"
            value={form.frecuenciaGhz}
            onChangeText={(v) => setForm({ ...form, frecuenciaGhz: v })}
            inputMode="decimal"
            style={{ flex: 1 }}
          />
          <Field
            label="Distancia (km)"
            value={form.distanciaKm}
            onChangeText={(v) => setForm({ ...form, distanciaKm: v })}
            inputMode="decimal"
            style={{ flex: 1 }}
          />
        </View>

        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          <Field
            label="Ganancia TX (dB)"
            value={form.gananciaTxDb}
            onChangeText={(v) => setForm({ ...form, gananciaTxDb: v })}
            inputMode="decimal"
            style={{ flex: 1 }}
          />
          <Field
            label="Ganancia RX (dB)"
            value={form.gananciaRxDb}
            onChangeText={(v) => setForm({ ...form, gananciaRxDb: v })}
            inputMode="decimal"
            style={{ flex: 1 }}
          />
          <Field
            label="Pérdida (dB)"
            value={form.perdidaDb}
            onChangeText={(v) => setForm({ ...form, perdidaDb: v })}
            inputMode="decimal"
            style={{ flex: 1 }}
          />
        </View>

        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.sm, marginTop: spacing.lg }}>
          <Btn label="Cancelar" variant="ghost" onPress={() => setModalVisible(false)} />
          <Btn label="Crear enlace" onPress={guardar} loading={crear.isPending} />
        </View>
      </ModalForm>
    </ScrollView>
  );
}