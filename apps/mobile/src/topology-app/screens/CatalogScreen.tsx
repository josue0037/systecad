import React, { useCallback, useEffect, useState } from 'react';
import { useEsperado } from "../utils/useEsperado";
import { ActivityIndicator, Linking, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { apiFetch } from '../../lib/api';
import { useAuthStore } from '../../store/auth-store';
import FormModal from '../components/FormModal';
import FichaEditor from '../components/FichaEditor';
import LabeledInput from '../components/LabeledInput';
import SimplePicker from '../components/SimplePicker';
import { TopologyIcon } from '../components/TopologyIcon';
import ImagePreview from '../components/ImagePreview';
import { comprimirSiNecesario } from '../utils/image';
import { CatalogEntry, DeviceModel } from '../types';

type Catalog = { deviceModels: Record<string, DeviceModel>; classifications: CatalogEntry[]; deviceTypesByClassification: Record<string, CatalogEntry[]> };
type EntryDraft = { id?: string; label: string; icon: string; parentId?: string };
type ModelDraft = { id?: string; name: string; classificationId: string; typeId: string; brand: string; model: string; ports: string; voltage: string; manualUrl: string; icon: string; photo: string };
const ICONS = ['device', 'cable', 'network', 'radio', 'battery', 'router', 'wifi', 'wrench', 'tower', 'server', 'database', 'satellite', 'shield', 'energy'];
const emptyModel = (): ModelDraft => ({ name: '', classificationId: '', typeId: '', brand: '', model: '', ports: '', voltage: '', manualUrl: '', icon: '', photo: '' });
const message = (error: unknown) => String((error as { message?: string })?.message ?? 'No se pudo completar la operación. Intenta de nuevo.');

function IconPicker({ value, onChange, inherit = false }: { value: string; onChange: (icon: string) => void; inherit?: boolean }) {
  return <View style={styles.iconRow}>
    {inherit && <TouchableOpacity accessibilityLabel="Heredar icono del tipo" onPress={() => onChange('')} style={[styles.chip, !value && styles.selected]}><Text>Usar icono del tipo</Text></TouchableOpacity>}
    {ICONS.map(icon => <TouchableOpacity key={icon} accessibilityLabel={`Icono ${icon}`} accessibilityState={{ selected: value === icon }} onPress={() => onChange(icon)} style={[styles.iconOption, value === icon && styles.selected]}><TopologyIcon name={icon} size={22} /></TouchableOpacity>)}
  </View>;
}

/** Single authoritative editor for shared model definitions across every diagram. */
export default function CatalogScreen() {
  const rol = useAuthStore(s => s.user?.rol);
  const canEdit = rol === 'ADMINISTRADOR';
  const [catalog, setCatalog] = useState<Catalog>({ deviceModels: {}, classifications: [], deviceTypesByClassification: {} });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const searchEsperado = useEsperado(search);
  const [estadoFiltro, setEstadoFiltro] = useState<'TODOS' | 'BORRADOR' | 'EN_REVISION' | 'VALIDADA'>('TODOS');
  const [soloMvp, setSoloMvp] = useState(false);
  const [fichaModelo, setFichaModelo] = useState<DeviceModel | null>(null);
  const [draft, setDraft] = useState<ModelDraft | null>(null);
  const [entry, setEntry] = useState<EntryDraft | null>(null);
  const load = useCallback(async () => {
    setLoading(true); setError('');
    try { setCatalog(await apiFetch<Catalog>('/catalogo-general')); }
    catch (e) { setError(message(e)); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const openModel = (model?: DeviceModel) => {
    setFormError('');
    setDraft(model ? { ...emptyModel(), id: model.id, name: model.name, classificationId: model.classificationId, typeId: model.typeId, brand: model.brand ?? '', model: model.model ?? '', icon: model.icon ?? '', photo: model.photo ?? '', manualUrl: model.manualUrl ?? '', ports: model.factorySpecs?.ports ?? '', voltage: model.factorySpecs?.voltage ?? '' } : emptyModel());
  };
  const patch = (value: Partial<ModelDraft>) => setDraft(previous => previous ? { ...previous, ...value } : previous);
  const saveModel = async () => {
    if (!draft || busy) return;
    if (!draft.name.trim() || !draft.classificationId || !draft.typeId) { setFormError('Completa nombre, categoría y tipo.'); return; }
    setBusy(true); setFormError('');
    try {
      const { id, ...data } = draft;
      await apiFetch(`/catalogo-general/modelos${id ? '/' + encodeURIComponent(id) : ''}`, { method: id ? 'PUT' : 'POST', body: JSON.stringify(data) });
      setDraft(null); await load();
    } catch (e) { setFormError(message(e)); }
    finally { setBusy(false); }
  };
  const saveEntry = async () => {
    if (!entry || busy) return;
    if (!entry.label.trim()) { setFormError('Escribe un nombre.'); return; }
    setBusy(true); setFormError('');
    try {
      const { id, ...data } = entry;
      await apiFetch(`/catalogo-general/categorias${id ? '/' + encodeURIComponent(id) : ''}`, { method: id ? 'PUT' : 'POST', body: JSON.stringify(data) });
      setEntry(null); await load();
    } catch (e) { setFormError(message(e)); }
    finally { setBusy(false); }
  };
  const pickPhoto = async () => {
    if (busy) return;
    setBusy(true); setFormError('');
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) { setFormError('Permite el acceso a las fotos para seleccionar una imagen.'); return; }
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], base64: true, quality: 0.6, allowsEditing: true, allowsMultipleSelection: false });
      if (result.canceled) return;
      const asset = result.assets[0];
      const mime = asset.mimeType ?? 'image/jpeg';
      if (!asset.base64 || !['image/jpeg', 'image/png', 'image/webp'].includes(mime)) { setFormError('Selecciona una foto JPG, PNG o WebP.'); return; }
const photo = await comprimirSiNecesario(`data:${mime};base64,${asset.base64}`);
      if (photo.length > 750000) { setFormError('La foto es demasiado grande. Usa una imagen menor de 550 KB.'); return; }
      patch({ photo });
    } catch (e) { setFormError(message(e)); }
    finally { setBusy(false); }
  };
  const editEntry = (value: EntryDraft) => { setFormError(''); setEntry(value); };
  const models = Object.values(catalog.deviceModels).filter(m =>
    [m.name, m.brand, m.model].some(v => v?.toLocaleLowerCase().includes(searchEsperado.trim().toLocaleLowerCase())) &&
    (estadoFiltro === 'TODOS' || m.fichaEstado === estadoFiltro) && (!soloMvp || m.mvp));
  return <View style={styles.root}>
    <View style={styles.header}>
      <View style={{ flex: 1 }}><Text style={styles.title}>Catálogo general</Text><Text style={styles.muted}>Una definición por modelo, compartida por todos los diagramas.</Text></View>
      {canEdit && <TouchableOpacity style={styles.primary} onPress={() => openModel()} disabled={loading}><Text style={styles.primaryText}>Nuevo dispositivo</Text></TouchableOpacity>}
    </View>
    {!!error && <View style={styles.errorBox}><Text style={styles.error}>{error}</Text><TouchableOpacity onPress={() => void load()}><Text style={styles.link}>Reintentar</Text></TouchableOpacity></View>}
    {loading ? <ActivityIndicator accessibilityLabel="Cargando catálogo" style={{ margin: 24 }} /> : <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.sectionHead}><Text style={styles.section}>Categorías y tipos</Text>{canEdit && <TouchableOpacity onPress={() => editEntry({ label: '', icon: 'device' })}><Text style={styles.link}>Nueva categoría</Text></TouchableOpacity>}</View>
      {catalog.classifications.map(category => <View key={category.id} style={styles.category}>
        <TouchableOpacity disabled={!canEdit} accessibilityLabel={`Editar categoría ${category.label}`} onPress={() => editEntry({ ...category, icon: category.icon ?? '' })} style={styles.categoryTitle}><TopologyIcon name={category.icon} /><Text style={styles.bold}>{category.label}</Text></TouchableOpacity>
        <View style={styles.iconRow}>{(catalog.deviceTypesByClassification[category.id] ?? []).map(type => <TouchableOpacity key={type.id} disabled={!canEdit} accessibilityLabel={`Editar tipo ${type.label}`} style={styles.chip} onPress={() => editEntry({ ...type, icon: type.icon ?? '', parentId: category.id })}><TopologyIcon name={type.icon ?? category.icon} size={16} /><Text>{type.label}</Text></TouchableOpacity>)}
          {canEdit && <TouchableOpacity style={styles.chip} onPress={() => editEntry({ label: '', icon: '', parentId: category.id })}><Text style={styles.link}>Añadir tipo</Text></TouchableOpacity>}
        </View>
      </View>)}
      <Text style={styles.section}>Dispositivos · {models.length}</Text>
      <TextInput accessibilityLabel="Buscar dispositivos" placeholder="Buscar por nombre, marca o modelo" value={search} onChangeText={setSearch} style={styles.search} />
      <View style={styles.iconRow}>
        {(['TODOS', 'BORRADOR', 'EN_REVISION', 'VALIDADA'] as const).map(estado =>
          <TouchableOpacity key={estado} accessibilityLabel={`Filtrar ${estado}`} accessibilityState={{ selected: estadoFiltro === estado }}
            style={[styles.chip, estadoFiltro === estado && styles.selected]} onPress={() => setEstadoFiltro(estado)}>
            <Text>{estado === 'TODOS' ? 'Todos' : estado === 'EN_REVISION' ? 'En revisión' : estado === 'VALIDADA' ? 'Validadas' : 'Borradores'}</Text>
          </TouchableOpacity>)}
        <TouchableOpacity accessibilityLabel="Solo MVP" accessibilityState={{ selected: soloMvp }} style={[styles.chip, soloMvp && styles.selected]} onPress={() => setSoloMvp(!soloMvp)}><Text>Solo MVP</Text></TouchableOpacity>
      </View>
      {!models.length && <Text style={styles.muted}>{search ? 'No hay coincidencias.' : 'No hay modelos todavía. Crea primero una categoría y un tipo, y después un dispositivo.'}</Text>}
      {models.map(model => {
        const category = catalog.classifications.find(c => c.id === model.classificationId);
        const type = catalog.deviceTypesByClassification[model.classificationId]?.find(t => t.id === model.typeId);
        return <TouchableOpacity key={model.id} testID={`catalog-model-${model.id}`} disabled={!canEdit} accessibilityLabel={`Editar ${model.name}`} onPress={() => openModel(model)} style={styles.model}>
          <View style={styles.modelHeading}>{model.photo ? <ImagePreview accessibilityLabel={`Foto de ${model.name}`} uri={model.photo} imageStyle={styles.photo} compact /> : null}<TopologyIcon name={model.icon ?? type?.icon ?? category?.icon} size={28} /><Text style={[styles.bold, { flex: 1 }]}>{model.name}</Text>{canEdit && <Text style={styles.link}>Editar</Text>}</View>
          <Text style={styles.muted}>{category?.label} · {type?.label}</Text>
          <View style={styles.iconRow}><Text style={styles.estado}>{model.fichaEstado === 'VALIDADA' ? 'Validada' : model.fichaEstado === 'EN_REVISION' ? 'En revisión' : 'Borrador'}</Text>{model.mvp && <Text style={styles.estado}>MVP</Text>}
            <TouchableOpacity testID={`catalog-ficha-${model.id}`} accessibilityLabel={`Ver ficha de ${model.name}`} onPress={() => setFichaModelo(model)}><Text style={styles.link}>Ver ficha</Text></TouchableOpacity>
          </View>
          <View style={styles.details}>{[['Marca', model.brand], ['Modelo', model.model], ['Puertos', model.factorySpecs?.ports], ['Voltaje de alimentación', model.factorySpecs?.voltage], ['URL del manual', model.manualUrl]].map(([label, value]) => <View key={label} style={styles.detail}><Text style={styles.label}>{label}</Text><Text selectable>{value || '—'}</Text></View>)}</View>
          {!!model.specifications?.length && <View><Text style={styles.label}>Especificaciones</Text>{model.specifications.map((dato, i) => <Text key={`${i}-${dato}`}>• {dato}</Text>)}</View>}
          {!!model.source && <TouchableOpacity accessibilityLabel={`Abrir fuente de ${model.name}`} onPress={() => { if (/^https?:\/\//.test(model.source!)) void Linking.openURL(model.source!); }}><Text style={styles.link}>Fuente: {model.source}</Text></TouchableOpacity>}
        </TouchableOpacity>;
      })}
    </ScrollView>}
    {draft && <FormModal visible title={draft.id ? 'Editar dispositivo del catálogo' : 'Nuevo dispositivo del catálogo'} onClose={() => !busy && setDraft(null)} onSave={() => void saveModel()} saving={busy}>
      <Text style={styles.muted}>Los cambios se aplican a todos los equipos que usan este modelo.</Text>
      {!!formError && <Text accessibilityRole="alert" style={styles.error}>{formError}</Text>}
      <LabeledInput label="Nombre" value={draft.name} onChangeText={name => patch({ name })} />
      <SimplePicker label="Categoría" noneLabel="Seleccionar categoría" options={catalog.classifications} value={draft.classificationId} onChange={id => patch({ classificationId: id ?? '', typeId: '' })} />
      <SimplePicker label="Tipo" noneLabel="Seleccionar tipo" options={catalog.deviceTypesByClassification[draft.classificationId] ?? []} value={draft.typeId} onChange={id => patch({ typeId: id ?? '' })} />
      <Text style={styles.label}>Icono</Text><IconPicker inherit value={draft.icon} onChange={icon => patch({ icon })} />
      <Text style={styles.label}>Foto del dispositivo</Text>
      {!!draft.photo && <ImagePreview accessibilityLabel="Vista previa de la foto" uri={draft.photo} imageStyle={styles.preview} />}
      <View style={styles.iconRow}><TouchableOpacity disabled={busy} style={styles.chip} onPress={() => void pickPhoto()}><Text style={styles.link}>Subir foto</Text></TouchableOpacity>{!!draft.photo && <TouchableOpacity style={styles.chip} onPress={() => patch({ photo: '' })}><Text>Quitar foto</Text></TouchableOpacity>}</View>
      <LabeledInput label="Marca" value={draft.brand} onChangeText={brand => patch({ brand })} />
      <LabeledInput label="Modelo" value={draft.model} onChangeText={model => patch({ model })} />
      <LabeledInput label="Puertos" value={draft.ports} onChangeText={ports => patch({ ports })} placeholder="Ej. 8 × RJ45 Gigabit" />
      <LabeledInput label="Voltaje de alimentación" value={draft.voltage} onChangeText={voltage => patch({ voltage })} />
      <LabeledInput label="URL del manual" value={draft.manualUrl} onChangeText={manualUrl => patch({ manualUrl })} autoCapitalize="none" placeholder="https://..." />
    </FormModal>}
    {entry && <FormModal visible title={entry.parentId ? 'Tipo de dispositivo' : 'Categoría'} onClose={() => !busy && setEntry(null)} onSave={() => void saveEntry()} saving={busy}>
      {!!formError && <Text accessibilityRole="alert" style={styles.error}>{formError}</Text>}
      <LabeledInput label="Nombre" value={entry.label} onChangeText={label => setEntry({ ...entry, label })} />
      <Text style={styles.label}>Icono</Text><IconPicker inherit={!!entry.parentId} value={entry.icon} onChange={icon => setEntry({ ...entry, icon })} />
    </FormModal>}
    {fichaModelo && <FichaEditor modelo={fichaModelo} rol={rol} onClose={() => setFichaModelo(null)} onChange={load} />}
  </View>;
}
const styles = StyleSheet.create({
  root: { flex: 1, minHeight: 0, backgroundColor: '#F8FAFC' },
  header: { padding: 16, backgroundColor: '#fff', flexDirection: 'row', flexWrap: 'wrap', gap: 12, alignItems: 'center', borderBottomWidth: 1, borderBottomColor: '#E2E8F0' },
  title: { fontSize: 20, fontWeight: '800', color: '#0F172A' }, muted: { fontSize: 13, lineHeight: 20, color: '#64748B', marginBottom: 8 },
  content: { padding: 16, gap: 12 }, section: { fontSize: 15, fontWeight: '700', color: '#334155' }, sectionHead: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 12 },
  category: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 12, padding: 12 }, categoryTitle: { flexDirection: 'row', gap: 8, alignItems: 'center', marginBottom: 10 },
  bold: { fontSize: 15, fontWeight: '700', color: '#0F172A' }, label: { fontSize: 12, color: '#64748B', marginBottom: 4 },
  iconRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }, chip: { minHeight: 40, flexDirection: 'row', gap: 6, alignItems: 'center', padding: 10, borderRadius: 8, borderWidth: 1, borderColor: '#CBD5E1', backgroundColor: '#fff' },
  iconOption: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 8, borderWidth: 1, borderColor: '#CBD5E1' }, selected: { borderColor: '#2563EB', backgroundColor: '#EFF6FF' },
  primary: { borderRadius: 8, backgroundColor: '#2563EB', padding: 12 }, primaryText: { color: '#fff', fontWeight: '700' }, link: { color: '#2563EB', fontWeight: '600' },
  model: { padding: 16, borderRadius: 12, borderWidth: 1, borderColor: '#E2E8F0', backgroundColor: '#fff' }, modelHeading: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 8 },
  photo: { width: 64, height: 64, borderRadius: 8 }, preview: { width: 180, height: 140, marginBottom: 12 }, details: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 }, detail: { flexBasis: 180, flexGrow: 1 },
  search: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#CBD5E1', padding: 12, borderRadius: 8 }, error: { color: '#B91C1C', marginVertical: 10 }, errorBox: { padding: 12, backgroundColor: '#FEF2F2' },
  estado: { fontSize: 12, fontWeight: '700', color: '#1D4ED8', backgroundColor: '#EFF6FF', padding: 6, borderRadius: 6 },
});
