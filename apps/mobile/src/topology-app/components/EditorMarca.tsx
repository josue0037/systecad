import React, { useEffect, useState } from "react";
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import type { EstadoMarca, Marca } from "../types";
import { COLOR_ESTADO, fechaCorta, nuevaMarca } from "../utils/estados";

interface Props {
  /** "Estado del puerto", "Estado del cable"… */
  titulo: string;
  marca?: Marca;
  motivos: string[];
  /** Qué se puede medir en sitio; sin unidad (UTP) no se pide medición. */
  unidad?: "V" | "dBm";
  /** Quién marca: se guarda con la fecha. */
  autor?: string;
  /** null = Funciona (se quita la marca). */
  onCambiar: (m: Marca | null) => void;
  /** Lo que la marca provoca, debajo de la fecha ("No admite cables nuevos"). */
  efecto?: string;
  testID?: string;
}

const OPCIONES: { id: EstadoMarca | "ok"; texto: string; color: string }[] = [
  { id: "ok", texto: "Funciona", color: "#16A34A" },
  { id: "no-funciona", texto: "No funciona", color: COLOR_ESTADO["no-funciona"] },
  { id: "deshabilitado", texto: "Deshabilitado", color: COLOR_ESTADO.deshabilitado },
];

/** Dos estados de campo (No funciona, Deshabilitado) con motivo, nota y medición; la fecha y el autor van solos. */
export default function EditorMarca({ titulo, marca, motivos, unidad, autor, onCambiar, efecto, testID }: Props) {
  const [nota, setNota] = useState(marca?.nota ?? "");
  const [medicion, setMedicion] = useState(marca?.medicion ? String(marca.medicion.valor) : "");
  const enLista = !marca?.motivo || motivos.includes(marca.motivo);
  const [otro, setOtro] = useState(enLista ? "" : marca?.motivo ?? "");
  const [conOtro, setConOtro] = useState(!enLista);
  useEffect(() => {
    setNota(marca?.nota ?? "");
    setMedicion(marca?.medicion ? String(marca.medicion.valor) : "");
  }, [marca?.fecha]);

  const guardar = (cambios: Partial<Marca>) => {
    if (!marca) return;
    const siguiente: Marca = { ...marca, ...cambios };
    for (const k of ["motivo", "nota", "medicion"] as const) if (siguiente[k] === undefined) delete siguiente[k];
    onCambiar(siguiente);
  };
  const guardarNota = () => { if (marca && (marca.nota ?? "") !== nota.trim()) guardar({ nota: nota.trim() || undefined }); };
  const guardarMedicion = () => {
    if (!marca || !unidad) return;
    const valor = Number(medicion.replace(",", ".").replace("−", "-"));
    const nueva = medicion.trim() && Number.isFinite(valor) ? { valor, unidad } : undefined;
    if (nueva?.valor !== marca.medicion?.valor) guardar({ medicion: nueva });
  };

  const actual = marca?.estado ?? "ok";
  return <View style={styles.caja} testID={testID}>
    <Text style={styles.titulo}>{titulo}</Text>
    <View style={styles.fila}>
      {OPCIONES.map(o => {
        const activo = actual === o.id;
        return <TouchableOpacity key={o.id} accessibilityRole="button" accessibilityState={{ selected: activo }} testID={`${testID ?? "marca"}-${o.id}`}
          onPress={() => o.id === "ok" ? onCambiar(null) : o.id !== actual && onCambiar(nuevaMarca(o.id, marca, autor))}
          style={[styles.chip, { borderColor: o.color }, activo && { backgroundColor: o.color }]}>
          <Text style={[styles.chipTexto, { color: activo ? "#FFFFFF" : o.color }]}>{o.texto}</Text>
        </TouchableOpacity>;
      })}
    </View>
    {marca ? <>
      <Text style={styles.etiqueta}>Motivo</Text>
      <View style={styles.fila}>
        {motivos.map(t => {
          const elegido = t === "Otro" ? conOtro : marca.motivo === t;
          return <TouchableOpacity key={t} accessibilityRole="button" accessibilityState={{ selected: elegido }}
            onPress={() => {
              if (t === "Otro") { setConOtro(true); if (otro.trim()) guardar({ motivo: otro.trim() }); return; }
              setConOtro(false);
              guardar({ motivo: marca.motivo === t ? undefined : t });
            }}
            style={[styles.motivo, elegido && styles.motivoElegido]}>
            <Text style={[styles.motivoTexto, elegido && styles.motivoTextoElegido]}>{t}</Text>
          </TouchableOpacity>;
        })}
      </View>
      {conOtro ? <TextInput value={otro} onChangeText={setOtro} onBlur={() => otro.trim() && guardar({ motivo: otro.trim() })}
        onSubmitEditing={() => otro.trim() && guardar({ motivo: otro.trim() })} placeholder="¿Qué tiene?" style={styles.entrada} maxLength={120}
        accessibilityLabel="Otro motivo" /> : null}
      <View style={styles.fila}>
        <TextInput value={nota} onChangeText={setNota} onBlur={guardarNota} onSubmitEditing={guardarNota} placeholder="Nota (opcional)"
          style={[styles.entrada, { flex: 1, minWidth: 140 }]} maxLength={500} accessibilityLabel="Nota" testID={testID ? `${testID}-nota` : undefined} />
        {unidad ? <TextInput value={medicion} onChangeText={setMedicion} onBlur={guardarMedicion} onSubmitEditing={guardarMedicion}
          placeholder={`Medición ${unidad}`} keyboardType="numbers-and-punctuation" style={[styles.entrada, { width: 110 }]} maxLength={10}
          accessibilityLabel={`Medición en ${unidad}`} testID={testID ? `${testID}-medicion` : undefined} /> : null}
      </View>
      <Text style={styles.meta}>Marcado {fechaCorta(marca.fecha)}{marca.autor ? ` · ${marca.autor}` : ""}{efecto ? ` · ${efecto}` : ""}</Text>
    </> : null}
  </View>;
}

const styles = StyleSheet.create({
  caja: { gap: 6, borderTopWidth: 1, borderTopColor: "#E5E7EB", marginTop: 6, paddingTop: 8 },
  titulo: { fontWeight: "800", color: "#111827", fontSize: 13 },
  fila: { flexDirection: "row", flexWrap: "wrap", gap: 6, alignItems: "center" },
  chip: { borderWidth: 1.5, borderRadius: 999, paddingHorizontal: 10, minHeight: 32, justifyContent: "center", backgroundColor: "#FFFFFF" },
  chipTexto: { fontWeight: "800", fontSize: 12 },
  etiqueta: { fontSize: 12, fontWeight: "700", color: "#374151" },
  motivo: { borderWidth: 1, borderColor: "#D1D5DB", borderRadius: 6, paddingHorizontal: 8, minHeight: 30, justifyContent: "center", backgroundColor: "#FFFFFF" },
  motivoElegido: { borderColor: "#2563EB", backgroundColor: "#EFF6FF" },
  motivoTexto: { fontSize: 12, color: "#4B5563", fontWeight: "600" },
  motivoTextoElegido: { color: "#1D4ED8" },
  entrada: { minHeight: 38, borderWidth: 1, borderColor: "#D1D5DB", borderRadius: 6, paddingHorizontal: 8, fontSize: 13, backgroundColor: "#FFFFFF" },
  meta: { fontSize: 11, color: "#6B7280" },
});
