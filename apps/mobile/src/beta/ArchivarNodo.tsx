// Archivar un nodo compartido (p. ej. uno repetido): deja de salir en Mis
// nodos para todos, sin borrar versiones, reportes ni solicitudes. Solo un
// validador, con motivo y doble confirmación; se recupera desde Archivados.
import React, { useEffect, useState } from "react";
import { Modal, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { X } from "lucide-react-native";
import { archivarNodo } from "./api";
import { Confirmacion } from "./HistorialNodo";

export function ModalArchivar({ nodo, onCerrar, onArchivado }: {
  nodo: { id: string; nombre: string } | null; onCerrar: () => void; onArchivado: (nombre: string) => void;
}) {
  const [motivo, setMotivo] = useState("");
  const [paso, setPaso] = useState<1 | 2>(1);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { setMotivo(""); setPaso(1); setOcupado(false); setError(null); }, [nodo?.id]);
  if (!nodo) return null;
  const archivar = async () => {
    setOcupado(true); setError(null);
    const r = await archivarNodo(nodo.id, motivo.trim());
    setOcupado(false);
    if (r.ok) onArchivado(nodo.nombre); else { setError(r.mensaje); setPaso(1); }
  };
  const falta = motivo.trim().length < 3 ? "Escribe por qué se archiva; queda guardado." : null;
  return <Modal visible transparent animationType="fade" onRequestClose={onCerrar}>
    <View style={styles.fondo}>
      <View style={styles.hoja} testID="modal-archivar">
        <View style={styles.encabezado}>
          <Text style={styles.titulo} numberOfLines={1}>Archivar · {nodo.nombre}</Text>
          <TouchableOpacity onPress={onCerrar} accessibilityRole="button" accessibilityLabel="Cancelar" style={styles.cerrar} testID="modal-archivar-cerrar"><X size={18} color="#374151" /></TouchableOpacity>
        </View>
        <View style={{ padding: 14, gap: 10 }}>
          <Text style={styles.meta}>El nodo deja de salir en Mis nodos para todos los técnicos. No se borra nada: sus versiones, reportes y solicitudes se guardan, y un validador lo puede recuperar desde Archivados.</Text>
          <TextInput value={motivo} onChangeText={setMotivo} multiline maxLength={500} editable={paso === 1}
            placeholder="¿Por qué se archiva? (p. ej. está repetido, el bueno es Torre Totolmajac)"
            style={styles.entrada} accessibilityLabel="Motivo para archivar" testID="archivar-motivo" />
          <Confirmacion paso={paso} listo={!falta} falta={falta} ocupado={ocupado} error={error} prefijo="archivar"
            primero="Archivar" segundo="Sí, archivar para todos" onPaso={setPaso} onConfirmar={() => void archivar()}
            aviso={`¿Seguro? Nadie volverá a ver «${nodo.nombre}» en Mis nodos hasta que un validador lo recupere.`} />
        </View>
      </View>
    </View>
  </Modal>;
}

const styles = StyleSheet.create({
  fondo: { flex: 1, backgroundColor: "rgba(17,24,39,0.45)", justifyContent: "center", alignItems: "center", padding: 12 },
  hoja: { width: "100%", maxWidth: 520, backgroundColor: "#F9FAFB", borderRadius: 14, overflow: "hidden" },
  encabezado: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: "#fff", borderBottomWidth: 1, borderBottomColor: "#E5E7EB" },
  titulo: { flex: 1, fontSize: 16, fontWeight: "800", color: "#111827" },
  cerrar: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  meta: { color: "#6B7280", fontSize: 12 },
  entrada: { minHeight: 64, borderWidth: 1, borderColor: "#D1D5DB", borderRadius: 8, padding: 10, backgroundColor: "#fff", textAlignVertical: "top" },
});
