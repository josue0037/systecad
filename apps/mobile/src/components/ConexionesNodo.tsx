import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, spacing } from '../theme';
import { estadoColor } from '../theme';
import {
  Badge,
  Btn,
  Card,
  EmptyState,
  ErrorHint,
  Loader,
  ModalForm,
  SelectPills,
} from './ui';
import { AutoSelect } from './AutoSelect';
import {
  useNodos,
  useInstancias,
  useEnlacesDelNodo,
  useConexionNodoMutation,
  useEnlaceMutations,
  Enlace,
  Instancia,
  NodoRef,
} from '../api/resources';
import { confirmar } from '../lib/confirm';

const Sentidos = ['EMITE', 'RECIBE'] as const;
type Sentido = (typeof Sentidos)[number];

interface InstanciaRef {
  id: string;
  nodoId: string;
  etiqueta: string;
}

function etiquetaEquipo(marca?: string | null, modelo?: string | null, serie?: string | null): string {
  return `${[marca, modelo].filter(Boolean).join(' ') || 'Equipo'} · ${serie ?? 'sin serie'}`;
}

function aRef(i: Instancia): InstanciaRef {
  return {
    id: i.id,
    nodoId: i.nodoId,
    etiqueta: `${etiquetaEquipo(i.catalogo?.marca, i.catalogo?.nombreModelo, i.numeroSerie)} (${i.id.slice(0, 8)})`,
  };
}

function refDesdeLeg(leg?: Enlace['instanciaEmisora'], nodoId?: string): InstanciaRef | null {
  if (!leg) return null;
  return {
    id: leg.id,
    nodoId: nodoId ?? '',
    etiqueta: `${etiquetaEquipo(leg.modelo?.marca, leg.modelo?.nombre, leg.numeroSerie)} (${leg.id.slice(0, 8)})`,
  };
}

/** Leg de "mi torre" y leg de la torre remota según la perspectiva del nodo. */
function legsDe(fila: Enlace, nodoId: string): { soyOrigen: boolean; remotoNodo: NodoRef; propio: Enlace['instanciaEmisora']; remoto: Enlace['instanciaEmisora'] } {
  const soyOrigen = fila.nodoOrigenId === nodoId;
  return {
    soyOrigen,
    remotoNodo: {
      id: soyOrigen ? fila.nodoDestinoId : fila.nodoOrigenId,
      nombreNodo: soyOrigen ? fila.nodoDestino?.nombreNodo ?? 'Nodo' : fila.nodoOrigen?.nombreNodo ?? 'Nodo',
    },
    propio: soyOrigen ? fila.instanciaEmisora : fila.instanciaReceptora,
    remoto: soyOrigen ? fila.instanciaReceptora : fila.instanciaEmisora,
  };
}

/** Sección "Conexión" del modal de Editar nodo: una fila por flujo direccional. */
export function ConexionesNodo({ nodoId, nodoNombre }: { nodoId: string; nodoNombre: string }) {
  const { data: filas, isLoading } = useEnlacesDelNodo(nodoId);
  const { data: nodos } = useNodos();
  const { data: instancias } = useInstancias();
  const { mutateAsync: guardarConexion, isPending: guardando } = useConexionNodoMutation();
  const { eliminar } = useEnlaceMutations();

  const [editor, setEditor] = useState(false);
  const [filaId, setFilaId] = useState<string | null>(null);
  const [nodoRemoto, setNodoRemoto] = useState<NodoRef | null>(null);
  const [dispoPropio, setDispoPropio] = useState<InstanciaRef | null>(null);
  const [dispoRemoto, setDispoRemoto] = useState<InstanciaRef | null>(null);
  const [sentido, setSentido] = useState<Sentido>('EMITE');
  const [errorFila, setErrorFila] = useState<string | null>(null);

  const opcionesNodos: NodoRef[] = (nodos ?? [])
    .filter((n) => n.id !== nodoId)
    .map((n) => ({ id: n.id, nombreNodo: n.nombreNodo }));
  const opcionesPropios = (instancias ?? []).filter((i) => i.nodoId === nodoId).map(aRef);
  const opcionesRemotos = (instancias ?? []).filter((i) => i.nodoId === nodoRemoto?.id).map(aRef);

  const cerrarEditor = () => {
    setEditor(false);
    setFilaId(null);
    setNodoRemoto(null);
    setDispoPropio(null);
    setDispoRemoto(null);
    setErrorFila(null);
  };

  const abrirNuevo = () => {
    setFilaId(null);
    setNodoRemoto(null);
    setDispoPropio(null);
    setDispoRemoto(null);
    setSentido('EMITE');
    setErrorFila(null);
    setEditor(true);
  };

  const abrirEditar = (fila: Enlace) => {
    const { soyOrigen, remotoNodo, propio, remoto } = legsDe(fila, nodoId);
    setFilaId(fila.id);
    setNodoRemoto(remotoNodo);
    setDispoPropio(refDesdeLeg(propio, nodoId));
    setDispoRemoto(refDesdeLeg(remoto, remotoNodo.id));
    setSentido(soyOrigen ? 'EMITE' : 'RECIBE');
    setErrorFila(null);
    setEditor(true);
  };

  const guardarFila = async () => {
    if (!nodoRemoto || !dispoPropio || !dispoRemoto) {
      setErrorFila('Selecciona el nodo y ambos dispositivos');
      return;
    }
    try {
      await guardarConexion({
        perspectivaNodoId: nodoId,
        nodoRemotoId: nodoRemoto.id,
        instanciaPropiaId: dispoPropio.id,
        instanciaRemotaId: dispoRemoto.id,
        sentido,
        tipoMedio: 'RADIOENLACE_RF',
        enlaceId: filaId ?? undefined,
      });
      cerrarEditor();
    } catch (e) {
      setErrorFila(e instanceof Error ? e.message : 'No se pudo guardar la conexión');
    }
  };

  const eliminarFila = (fila: Enlace) => {
    const { remotoNodo } = legsDe(fila, nodoId);
    if (!confirmar(`¿Eliminar la conexión con ${remotoNodo.nombreNodo}?`)) return;
    eliminar.mutate(fila.id);
  };

  return (
    <View>
      <View style={styles.header}>
        <Text style={styles.title}>Conexiones RF</Text>
        <Btn label="+ Agregar conexión" onPress={abrirNuevo} />
      </View>

      {isLoading ? <Loader label="Cargando conexiones…" /> : null}
      {!isLoading && (filas?.length ?? 0) === 0 ? (
        <EmptyState texto="Sin conexiones RF aún. Agrega una para documentar el flujo por sentido." />
      ) : null}

      <View style={{ gap: spacing.md }}>
        {(filas ?? []).map((fila) => {
          const { soyOrigen, propio, remoto } = legsDe(fila, nodoId);
          const labelPropio = etiquetaEquipo(propio?.modelo?.marca, propio?.modelo?.nombre, propio?.numeroSerie);
          const labelRemoto = etiquetaEquipo(remoto?.modelo?.marca, remoto?.modelo?.nombre, remoto?.numeroSerie);
          const remotoNombre = soyOrigen ? fila.nodoDestino?.nombreNodo : fila.nodoOrigen?.nombreNodo;
          return (
            <Card key={fila.id} style={styles.fila}>
              <View style={styles.filaBadges}>
                <Badge valor={soyOrigen ? 'EMITE' : 'RECIBE'} color={soyOrigen ? colors.primary : colors.accent} text={soyOrigen ? '→ Emite' : '← Recibe'} />
                <Badge valor={null} text={remotoNombre ?? 'Nodo'} />
                <Badge valor={fila.estadoLegTx} color={estadoColor[fila.estadoLegTx]} />
              </View>
              <Text style={styles.frase}>
                {soyOrigen ? `Emite hacia ${labelRemoto} en ${remotoNombre ?? ''}` : `Recibe del ${labelRemoto} en ${remotoNombre ?? ''}`}
              </Text>
              <Text style={styles.dispositivo}>{labelPropio} → {labelRemoto}</Text>
              <View style={styles.filaAcciones}>
                <Btn label="Editar conexión" variant="ghost" onPress={() => abrirEditar(fila)} />
                <Btn label="Eliminar conexión" variant="ghost" onPress={() => eliminarFila(fila)} />
              </View>
            </Card>
          );
        })}
      </View>

      <ModalForm
        visible={editor}
        onClose={cerrarEditor}
        title={filaId ? 'Editar conexión' : 'Agregar conexión'}
        width={560}
      >
        {errorFila ? <ErrorHint mensaje={errorFila} /> : null}

        <AutoSelect
          label={`Nodo (excluye ${nodoNombre})`}
          value={nodoRemoto}
          options={opcionesNodos}
          getLabel={(n) => n.nombreNodo}
          onSelect={(n) => {
            setNodoRemoto(n);
            setDispoRemoto(null); // cambiar el nodo invalida el dispositivo remoto
          }}
        />

        {nodoRemoto && opcionesRemotos.length === 0 ? (
          <Text style={styles.hint}>Arma la topología de la torre antes de conectar.</Text>
        ) : null}
        <AutoSelect
          label={`Dispositivo en ${nodoRemoto?.nombreNodo ?? 'la torre remota'}`}
          value={dispoRemoto}
          options={opcionesRemotos}
          getLabel={(i) => i.etiqueta}
          onSelect={setDispoRemoto}
          placeholder="Seleccionar dispositivo…"
        />

        {opcionesPropios.length === 0 ? (
          <Text style={styles.hint}>Este nodo aún no tiene dispositivos en su topología.</Text>
        ) : null}
        <AutoSelect
          label="Mi dispositivo"
          value={dispoPropio}
          options={opcionesPropios}
          getLabel={(i) => i.etiqueta}
          onSelect={setDispoPropio}
          placeholder="Seleccionar dispositivo…"
        />

        <SelectPills
          label="Sentido"
          options={Sentidos}
          optionLabels={{ EMITE: 'Emite →', RECIBE: '← Recibe' }}
          value={sentido}
          onChange={setSentido}
        />

        <View style={styles.acciones}>
          <Btn label="Cancelar" variant="ghost" onPress={cerrarEditor} />
          <Btn label="Guardar conexión" onPress={guardarFila} loading={guardando} />
        </View>
      </ModalForm>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.lg,
    gap: spacing.md,
  },
  title: { fontSize: 15, fontWeight: '700', color: colors.text },
  fila: { padding: spacing.md + 2 },
  filaBadges: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.xs, alignItems: 'center', flexWrap: 'wrap' },
  frase: { fontSize: 13, color: colors.text, marginBottom: spacing.xs },
  dispositivo: { fontSize: 12, color: colors.textMuted },
  filaAcciones: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  hint: { fontSize: 12, color: colors.warning, marginTop: -spacing.sm, marginBottom: spacing.sm },
  acciones: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.sm, marginTop: spacing.lg },
});