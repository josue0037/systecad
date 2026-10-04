import React, { useEffect } from "react";
import { Animated, View } from "react-native";
import { useLocatePulse } from "../utils/useLocatePulse";

interface Props { cx: number; cy: number; onDone: () => void }

export default function FocusRing({ cx, cy, onDone }: Props) {
  const { opacity, scale } = useLocatePulse();
  useEffect(() => {
    const timer = setTimeout(onDone, 2800);
    return () => clearTimeout(timer);
  }, [onDone]);
  return (
    <View testID="canvas-focus-ring" pointerEvents="none" style={{ position: "absolute", left: cx - 46, top: cy - 46, width: 92, height: 92, zIndex: 10, alignItems: "center", justifyContent: "center" }}>
      <Animated.View style={{ position: "absolute", width: 92, height: 92, borderRadius: 46, borderWidth: 3, borderColor: "#2563EB", backgroundColor: "rgba(37,99,235,0.08)", opacity, transform: [{ scale }] }} />
      <View style={{ width: 72, height: 72, borderRadius: 36, borderWidth: 2, borderColor: "#fff" }} />
    </View>
  );
}
