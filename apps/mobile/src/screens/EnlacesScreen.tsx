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
  useInstancias,
  useEnlaces,
  useEnlaceMutations,
  Enlace,
  Instancia,
  NodoRef,
} from '../api/resources';
import { confirmar } from '../lib/confirm';

const TipoMedio = ['RADIOENLACE_RF', 'FIBRA_OPTICA'] as const;
const EstadoLeg = ['ACTIVO', 'INACTIVO', 'DEGRADADO', 'CAIDO'] as const;

/** Ref para AutoSelect de instancia (opciones filtradas por nodo). */
interface InstanciaRef {
  id: string;
  nodoId: string;
  etiqueta: string;
}

function etiquetaInstancia(i: Instancia): string {
  const equipo = [i.catalogo?.marca, i.catalogo?.nombreModelo]
    .filter(Boolean)
    .join(' ');
  return `${equipo || 'Equipo'} · ${i.numeroSerie ?? 'sin serie'} (${i.id.slice(0, 8)})`;
}

function aRef(i: Instancia): InstanciaRef {
  return { id: i.id, nodoId: i.nodoId, etiqueta: etiquetaInstancia(i) };
}

const INITIAL_FORM = {
  tipoMedio: 'RADIOENLACE_RF' as string,
  estadoLegTx: 'ACTIVO' as string,
  estadoLegRx: 'ACTIVO' as string,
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
  const [emisoraSel, setEmisoraSel] = useState<InstanciaRef | null>(null);
  const [receptoraSel, setReceptoraSel] = useState<InstanciaRef | null>(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [formError, setFormError] = useState<string | null>(null);

  const { data: enlaces, isLoading, error } = useEnlaces();
  const { data: nodos } = useNodos();
  const { data: instancias } = useInstancias();
  const { crear, actualizar, eliminar } = useEnlaceMutations();
  const opcionesNodos: NodoRef[] = (nodos ?? []).map((n) => ({
    id: n.id,
    nombreNodo: n.nombreNodo,
  }));

  // Instancias candidatas por leg: filtro client-side por el nodo elegido.
  // Cada una es "emisora del sentido origen→destino" y a la vez
  // "receptora del sentido destino→origen" — así se modela la asimetría.
  const opcionesEmisora = (instancias ?? [])
    .filter((i) => i.nodoId === origenSel?.id)
    .map(aRef);
  const opcionesReceptora = (instancias ?? [])
    .filter((i) => i.nodoId === destinoSel?.id)
    .map(aRef);

  const openCrear = () => {
    setEditing(null);
    setOrigenSel(null);
    setDestinoSel(null);
    setEmisoraSel(null);
    setReceptoraSel(null);
    setForm(INITIAL_FORM);
    setFormError(null);
    setModalVisible(true);
  };

  const openEditar = (enlace: Enlace) => {
    setEditing(enlace);
    setOrigenSel(enlace.nodoOrigen ?? null);
    setDestinoSel(enlace.nodoDestino ?? null);
    const emi = enlace.instanciaEmisora;
    const rec = enlace.instanciaReceptora;
    setEmisoraSel(
      emi
        ? {
            id: emi.id,
            nodoId: enlace.nodoOrigenId,
            etiqueta: `${[emi.modelo?.marca, emi.modelo?.nombre]
              .filter(Boolean)
              .join(' ')} · ${emi.numeroSerie ?? 'sin serie'} (${emi.id.slice(0, 8)})`,
          }
        : null,
    );
    setReceptoraSel(
      rec
        ? {
            id: rec.id,
            nodoId: enlace.nodoDestinoId,
            etiqueta: `${[rec.modelo?.marca, rec.modelo?.nombre]
              .filter(Boolean)
              .join(' ')} · ${rec.numeroSerie ?? 'sin serie'} (${rec.id.slice(0, 8)})`,
          }
        : null,
    );
    setForm({
      tipoMedio: enlace.tipoMedio,
      estadoLegTx: enlace.estadoLegTx,
      estadoLegRx: enlace.estadoLegRx,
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
      estadoLegTx: form.estadoLegTx,
      estadoLegRx: form.estadoLegRx,
    };
    if (emisoraSel) payload.instanciaEmisoraId = emisoraSel.id;
    if (receptoraSel) payload.instanciaReceptoraId = receptoraSel.id;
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

  const dispositivo = (i?: Enlace['instanciaEmisora']) =>
    i ? `${[i.modelo?.marca, i.modelo?.nombre].filter(Boolean).join(' ') || 'Equipo'} · ${i.numeroSerie ?? 'sin serie'}` : '—';

  return (
    <ScrollView>
      <PageHeader
        title="Enlaces RF"
        subtitle="Flujo por sentido entre nodos (TX origen→destino / RX destino→origen)"
        actions={<Btn label="+ Nuevo enlace" onPress={openCrear} />}
      />

      {error ? <ErrorHint mensaje={error.message} /> : null}
      {isLoading ? (
        <Loader />
      ) : (
        <DataTable columnas={['Origen', 'Destino', 'Dispositivos', 'Medio', 'TX →', '← RX']}>
          {(enlaces ?? []).map((e) => (
            <TableRow
              key={e.id}
              columnaW={['16%', '16%', '24%', '12%', '16%', '16%']}
              onPress={() => openEditar(e)}
            >
              <Text style={{ fontWeight: '600' }}>{e.nodoOrigen?.nombreNodo ?? '—'}</Text>
              <Text style={{ fontWeight: '600' }}>{e.nodoDestino?.nombreNodo ?? '—'}</Text>
              <Text style={{ fontSize: 12, color: colors.textMuted }}>{dispositivo(e.instanciaEmisora)} → {dispositivo(e.instanciaReceptora)}</Text>
              <Badge valor={e.tipoMedio} />
              <Badge valor={e.estadoLegTx} color={estadoColor[e.estadoLegTx]} />
              <Badge valor={e.estadoLegRx} color={estadoColor[e.estadoLegRx]} />
            </TableRow>
          ))}
        </DataTable>
      )}

      <ModalForm
        visible={modalVisible}
        onClose={() => setModalVisible(false)}
        title="Nuevo enlace"
        width={680}
      >
        {formError ? <ErrorHint mensaje={formError} /> : null}

        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          <View style={{ flex: 1 }}>
            <AutoSelect
              label="Nodo origen"
              value={origenSel}
              options={opcionesNodos}
              getLabel={(n) => n.nombreNodo}
              onSelect={(n) => {
                setOrigenSel(n);
                setEmisoraSel(null); // cambiar el nodo invalida la instancia emisora
              }}
            />
          </View>
          <View style={{ flex: 1 }}>
            <AutoSelect
              label="Nodo destino"
              value={destinoSel}
              options={opcionesNodos}
              getLabel={(n) => n.nombreNodo}
              onSelect={(n) => {
                setDestinoSel(n);
                setReceptoraSel(null); // cambiar el nodo invalida la instancia receptora
              }}
            />
          </View>
        </View>

        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          <View style={{ flex: 1 }}>
            <AutoSelect
              label="Dispositivo emisor (radia origen → destino)"
              value={emisoraSel}
              options={opcionesEmisora}
              getLabel={(i) => i.etiqueta}
              onSelect={setEmisoraSel}
              placeholder="Seleccionar dispositivo…"
            />
          </View>
          <View style={{ flex: 1 }}>
            <AutoSelect
              label="Dispositivo receptor (radia destino → origen)"
              value={receptoraSel}
              options={opcionesReceptora}
              getLabel={(i) => i.etiqueta}
              onSelect={setReceptoraSel}
              placeholder="Seleccionar dispositivo…"
            />
          </View>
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
              label="Estado TX → (origen→destino)"
              options={EstadoLeg}
              value={form.estadoLegTx as any}
              onChange={(v) => setForm({ ...form, estadoLegTx: v })}
            />
          </View>
          <View style={{ flex: 1 }}>
            <SelectPills
              label="Estado ← RX (destino→origen)"
              options={EstadoLeg}
              value={form.estadoLegRx as any}
              onChange={(v) => setForm({ ...form, estadoLegRx: v })}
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
