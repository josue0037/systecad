import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { FichaModeloSchema, type FichaModelo } from '@compuzells/core';
import { apiFetch } from '../../lib/api';
import type { DeviceModel } from '../types';
import FormModal from './FormModal';

type Estado = 'BORRADOR' | 'EN_REVISION' | 'VALIDADA';
type Respuesta = {
  ficha: FichaModelo | null;
  fichaEstado: Estado;
  fichaVersion: number;
  validadoPor: { nombre: string; email: string } | null;
  motivoRechazo: string | null;
};
const etiqueta = (estado: Estado) => estado === 'EN_REVISION' ? 'En revisión' : estado === 'VALIDADA' ? 'Validada' : 'Borrador';
const mensaje = (error: unknown) => String((error as { message?: unknown })?.message ?? 'No se pudo completar la operación.');
const ruta = (id: string) => `/catalogo-general/modelos/${encodeURIComponent(id)}/ficha`;

function erroresFormato(input: string, slug?: string): { ficha: FichaModelo | null; errores: string[] } {
  let json: unknown;
  try { json = JSON.parse(input); }
  catch { return { ficha: null, errores: ['El texto no es JSON válido. Revisa comas, llaves y comillas.'] }; }
  if (slug && json && typeof json === 'object' && !Array.isArray(json)) {
    const ficha = json as Record<string, unknown>;
    if (!ficha.id) json = { ...ficha, id: slug };
    else if (ficha.id !== slug) return { ficha: null, errores: ['La ficha es de otro modelo. Revisa el id del JSON.'] };
  }
  const resultado = FichaModeloSchema.safeParse(json);
  if (resultado.success) return { ficha: resultado.data, errores: [] };
  return { ficha: null, errores: resultado.error.issues.map(issue => {
    const campo = issue.path.join('.') || 'ficha';
    const detalle = issue.code === 'invalid_type' ? 'falta o tiene un tipo incorrecto'
      : issue.code === 'invalid_enum_value' ? 'tiene un valor no permitido'
      : issue.code === 'invalid_string' ? 'tiene un formato inválido'
      : issue.message;
    return `${campo}: ${detalle}`;
  }) };
}

export default function FichaEditor({ modelo, rol, onClose, onChange }: {
  modelo: DeviceModel;
  rol?: string;
  onClose: () => void;
  onChange: () => Promise<void>;
}) {
  const puedeEditar = rol === 'ADMINISTRADOR' || rol === 'TECNICO_EXPERTO';
  const puedeFirmar = rol === 'TECNICO_EXPERTO';
  const [respuesta, setRespuesta] = useState<Respuesta | null>(null);
  const [texto, setTexto] = useState('');
  const [errores, setErrores] = useState<string[]>([]);
  const [resumen, setResumen] = useState<FichaModelo | null>(null);
  const [motivo, setMotivo] = useState('');
  const [cargando, setCargando] = useState(true);
  const [ocupado, setOcupado] = useState(false);

  const cargar = useCallback(async () => {
    setCargando(true);
    try {
      const data = await apiFetch<Respuesta>(ruta(modelo.id));
      setRespuesta(data);
      setTexto(data.ficha ? JSON.stringify(data.ficha, null, 2) : '');
      setResumen(data.ficha);
      setErrores([]);
    } catch (error) { setErrores([mensaje(error)]); }
    finally { setCargando(false); }
  }, [modelo.id]);
  useEffect(() => { void cargar(); }, [cargar]);

  const validarFormato = () => {
    const resultado = erroresFormato(texto, modelo.slug);
    setErrores(resultado.errores);
    setResumen(resultado.ficha);
    return resultado.ficha;
  };
  const guardar = async () => {
    if (ocupado) return;
    const ficha = validarFormato();
    if (!ficha) return;
    setOcupado(true);
    try {
      await apiFetch(ruta(modelo.id), { method: 'PUT', body: JSON.stringify(ficha) });
      await cargar(); await onChange();
    } catch (error) { setErrores([mensaje(error)]); }
    finally { setOcupado(false); }
  };
  const transicion = async (accion: 'enviar-revision' | 'validar' | 'rechazar') => {
    if (ocupado) return;
    if (accion === 'rechazar' && !motivo.trim()) { setErrores(['Escribe el motivo del rechazo.']); return; }
    setOcupado(true); setErrores([]);
    try {
      await apiFetch(`${ruta(modelo.id)}/${accion}`, { method: 'POST', body: accion === 'rechazar' ? JSON.stringify({ motivo }) : undefined });
      setMotivo(''); await cargar(); await onChange();
    } catch (error) { setErrores([mensaje(error)]); }
    finally { setOcupado(false); }
  };

  return <FormModal visible title={`Ficha · ${modelo.name}`} onClose={onClose} onSave={puedeEditar ? () => void guardar() : undefined} saving={ocupado}>
    {cargando ? <ActivityIndicator accessibilityLabel="Cargando ficha" /> : <View style={styles.body}>
      <Text style={styles.estado}>Estado: {etiqueta(respuesta?.fichaEstado ?? 'BORRADOR')} · versión {respuesta?.fichaVersion ?? 0}</Text>
      {respuesta?.validadoPor && <Text>Validada por {respuesta.validadoPor.nombre} ({respuesta.validadoPor.email})</Text>}
      {respuesta?.motivoRechazo && <Text style={styles.error}>Motivo anterior: {respuesta.motivoRechazo}</Text>}
      {rol === 'TECNICO_CAMPO' && !respuesta?.ficha && <Text>Ficha en revisión.</Text>}
      {puedeEditar && <>
        <Text style={styles.label}>JSON de la ficha</Text>
        <TextInput testID="ficha-json" accessibilityLabel="JSON de la ficha" multiline value={texto}
          onChangeText={value => { setTexto(value); setResumen(null); setErrores([]); }}
          autoCapitalize="none" autoCorrect={false} style={styles.editor} placeholder="Pega aquí el JSON de la ficha" />
        <TouchableOpacity testID="ficha-validar-formato" style={styles.boton} onPress={validarFormato}><Text style={styles.link}>Validar formato</Text></TouchableOpacity>
      </>}
      {!!errores.length && <View accessibilityRole="alert" testID="ficha-errores">{errores.map((error, i) => <Text key={`${i}-${error}`} style={styles.error}>{error}</Text>)}</View>}
      {resumen && <View testID="ficha-resumen">
        <Text style={styles.label}>Puertos de {resumen.modelo}</Text>
        <Text style={styles.cabecera}>ID · Tipo · Conector · Polaridad · V · A · PoE</Text>
        {resumen.puertos.map(puerto => <Text key={puerto.id} style={styles.fila}>
          {puerto.id} · {puerto.tipo} · {puerto.conector.familia} · {puerto.polaridad ?? '—'} · {Array.isArray(puerto.v) ? puerto.v.join('/') : puerto.v ?? '—'} · {puerto.imax ?? '—'} · {puerto.poe ?? '—'}
        </Text>)}
      </View>}
      {puedeEditar && respuesta?.fichaEstado === 'BORRADOR' && !!respuesta.ficha &&
        <TouchableOpacity testID="ficha-enviar" style={styles.boton} disabled={ocupado} onPress={() => void transicion('enviar-revision')}><Text style={styles.link}>Enviar a revisión</Text></TouchableOpacity>}
      {puedeFirmar && respuesta?.fichaEstado === 'EN_REVISION' && <>
        <TouchableOpacity testID="ficha-validar" style={styles.boton} disabled={ocupado} onPress={() => void transicion('validar')}><Text style={styles.link}>Validar ficha</Text></TouchableOpacity>
        <TextInput accessibilityLabel="Motivo del rechazo" placeholder="Motivo del rechazo" value={motivo} onChangeText={setMotivo} style={styles.motivo} />
        <TouchableOpacity testID="ficha-rechazar" style={styles.boton} disabled={ocupado} onPress={() => void transicion('rechazar')}><Text style={styles.error}>Rechazar ficha</Text></TouchableOpacity>
      </>}
    </View>}
  </FormModal>;
}

const styles = StyleSheet.create({
  body: { gap: 12 }, estado: { fontWeight: '700', color: '#334155' }, label: { fontWeight: '700', color: '#334155' },
  editor: { minHeight: 220, borderWidth: 1, borderColor: '#CBD5E1', backgroundColor: '#fff', padding: 12, textAlignVertical: 'top', fontFamily: 'monospace' },
  motivo: { borderWidth: 1, borderColor: '#CBD5E1', padding: 10, backgroundColor: '#fff' },
  boton: { padding: 12, borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 8, backgroundColor: '#fff' },
  link: { color: '#2563EB', fontWeight: '700' }, error: { color: '#B91C1C' },
  cabecera: { fontWeight: '700', color: '#475569' }, fila: { paddingVertical: 5, borderBottomWidth: 1, borderBottomColor: '#E2E8F0' },
});
