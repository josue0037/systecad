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
  useCatalogo,
  useInstancias,
  useInstanciaMutations,
  Instancia,
  NodoRef,
  CatalogoItem,
} from '../api/resources';
import { confirmar } from '../lib/confirm';

const EstadoInstancia = ['OPERATIVO', 'MANTENIMIENTO', 'FALLA', 'RETIRADO'] as const;

const INITIAL_FORM = {
  numeroSerie: '',
  ubicacionSitio: '',
  ipGestion: '',
  fechaInstalacion: '',
  estadoInstancia: 'OPERATIVO' as string,
  configuracion: '',
  notas: '',
};

export function InstanciasScreen() {
  const [modalVisible, setModalVisible] = useState(false);
  const [editing, setEditing] = useState<Instancia | null>(null);
  const [nodoSel, setNodoSel] = useState<NodoRef | null>(null);
  const [catalogoSel, setCatalogoSel] = useState<CatalogoItem | null>(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [formError, setFormError] = useState<string | null>(null);

  const { data: instancias, isLoading, error } = useInstancias();
  const { data: nodos } = useNodos();
  const { data: catalogo } = useCatalogo();
  const { crear, actualizar, eliminar } = useInstanciaMutations();
  const opcionesNodos: NodoRef[] = (nodos ?? []).map((n) => ({
    id: n.id,
    nombreNodo: n.nombreNodo,
  }));

  const openCrear = () => {
    setEditing(null);
    setNodoSel(null);
    setCatalogoSel(null);
    setForm(INITIAL_FORM);
    setFormError(null);
    setModalVisible(true);
  };

  const openEditar = (inst: Instancia) => {
    setEditing(inst);
    setNodoSel(inst.nodo ?? null);
    setCatalogoSel(inst.catalogo ?? null);
    setForm({
      numeroSerie: inst.numeroSerie ?? '',
      ubicacionSitio: inst.ubicacionSitio ?? '',
      ipGestion: inst.ipGestion ?? '',
      fechaInstalacion: inst.fechaInstalacion ? inst.fechaInstalacion.slice(0, 10) : '',
      estadoInstancia: inst.estadoInstancia,
      configuracion: inst.configuracion ? JSON.stringify(inst.configuracion, null, 2) : '',
      notas: inst.notas ?? '',
    });
    setFormError(null);
    setModalVisible(true);
  };

  const guardar = async () => {
    if (!nodoSel || !catalogoSel) {
      setFormError('Selecciona nodo y equipo del catálogo');
      return;
    }
    let configParse: Record<string, unknown> | undefined;
    if (form.configuracion.trim()) {
      try {
        configParse = JSON.parse(form.configuracion);
      } catch {
        setFormError('Configuración: JSON inválido');
        return;
      }
    }
    const payload: Record<string, unknown> = {
      nodoId: nodoSel.id,
      catalogoId: catalogoSel.id,
      estadoInstancia: form.estadoInstancia,
    };
    if (form.numeroSerie) payload.numeroSerie = form.numeroSerie;
    if (form.ubicacionSitio) payload.ubicacionSitio = form.ubicacionSitio;
    if (form.ipGestion) payload.ipGestion = form.ipGestion;
    payload.fechaInstalacion = form.fechaInstalacion || undefined;
    if (form.notas) payload.notas = form.notas;
    if (configParse) payload.configuracion = configParse;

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

  const confirmarEliminar = (inst: Instancia) => {
    if (!confirmar(`¿Eliminar instancia ${inst.numeroSerie ?? ''}?`)) return;
    eliminar.mutate(inst.id);
  };

  return (
    <ScrollView>
      <PageHeader
        title="Instancias en sitio"
        subtitle="Equipos físicos instalados en cada nodo"
        actions={<Btn label="+ Asignar equipo" onPress={openCrear} />}
      />

      {error ? <ErrorHint mensaje={error.message} /> : null}
      {isLoading ? (
        <Loader />
      ) : (
        <DataTable
          columnas={['Nodo', 'Equipo', 'Serie', 'Ubicación', 'IP', 'Estado']}
        >
          {(instancias ?? []).map((inst) => (
            <TableRow
              key={inst.id}
              columnaW={['18%', '24%', '16%', '16%', '14%', '12%']}
              onPress={() => openEditar(inst)}
            >
              <Badge valor={null} text={inst.nodo?.nombreNodo ?? '—'} />
              <Text style={{ fontWeight: '600' }}>{inst.catalogo?.nombreModelo ?? '—'}</Text>
              <Text>{inst.numeroSerie ?? '—'}</Text>
              <Text>{inst.ubicacionSitio ?? '—'}</Text>
              <Text>{inst.ipGestion ?? '—'}</Text>
              <Badge valor={inst.estadoInstancia} color={estadoColor[inst.estadoInstancia]} />
            </TableRow>
          ))}
        </DataTable>
      )}

      {/* Modal */}
      <ModalForm
        visible={modalVisible}
        onClose={() => setModalVisible(false)}
        title={editing ? 'Editar instancia' : 'Asignar equipo al sitio'}
        width={620}
      >
        {formError ? <ErrorHint mensaje={formError} /> : null}

        <AutoSelect
          label="Nodo *"
          value={nodoSel}
          options={opcionesNodos}
          getLabel={(n) => n.nombreNodo}
          onSelect={(n) => {
            setNodoSel(n);
            const completo = nodos?.find((x) => x.id === n.id);
            if (!form.ipGestion && completo?.direccionIp) {
              setForm({ ...form, ipGestion: completo.direccionIp });
            }
          }}
        />
        <AutoSelect
          label="Equipo del catálogo *"
          value={catalogoSel}
          options={catalogo ?? []}
          getLabel={(c) => `${c.nombreModelo} (${c.marca ?? '—'})`}
          onSelect={setCatalogoSel}
        />

        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          <Field
            label="Número de serie"
            value={form.numeroSerie}
            onChangeText={(v) => setForm({ ...form, numeroSerie: v })}
            placeholder="ERX-0042"
            style={{ flex: 1 }}
          />
          <Field
            label="IP de gestión"
            value={form.ipGestion}
            onChangeText={(v) => setForm({ ...form, ipGestion: v })}
            placeholder="10.10.1.12"
            style={{ flex: 1 }}
          />
        </View>

        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          <Field
            label="Ubicación en sitio"
            value={form.ubicacionSitio}
            onChangeText={(v) => setForm({ ...form, ubicacionSitio: v })}
            placeholder="Rack 1 - U5"
            style={{ flex: 1 }}
          />
          <Field
            label="Fecha de instalación"
            value={form.fechaInstalacion}
            onChangeText={(v) => setForm({ ...form, fechaInstalacion: v })}
            placeholder="2026-09-15"
            style={{ flex: 1 }}
          />
        </View>

        <SelectPills
          label="Estado"
          options={EstadoInstancia}
          value={form.estadoInstancia as any}
          onChange={(v) => setForm({ ...form, estadoInstancia: v })}
        />

        <Field
          label="Configuración real del equipo (JSON)"
          value={form.configuracion}
          onChangeText={(v) => setForm({ ...form, configuracion: v })}
          placeholder='{"vlan": 20, "ssid": "LINK-1", "canal": 149}'
          multiline
          numberOfLines={4}
          style={{ height: 100, textAlignVertical: 'top' }}
        />
        <Field
          label="Notas"
          value={form.notas}
          onChangeText={(v) => setForm({ ...form, notas: v })}
          placeholder="Antena apuntando al mástil sur…"
          multiline
          numberOfLines={3}
          style={{ height: 72, textAlignVertical: 'top' }}
        />

        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.sm, marginTop: spacing.lg }}>
          <Btn label="Cancelar" variant="ghost" onPress={() => setModalVisible(false)} />
          <Btn
            label={editing ? 'Guardar cambios' : 'Asignar equipo'}
            onPress={guardar}
            loading={crear.isPending || actualizar.isPending}
          />
        </View>
      </ModalForm>
    </ScrollView>
  );
}

// corregir tipado: Badge acepta valor/texto; este tag con texto
// (la referencia 'saludado' no existe; se corrige en la celda nodo)