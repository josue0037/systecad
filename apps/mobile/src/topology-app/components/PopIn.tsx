import React, { useEffect, useRef } from "react";
import { Animated } from "react-native";

interface Props {
  children: React.ReactNode;
}

/** Aparece creciendo con un pequeño rebote. Usa el Animated de React Native (sin librería nativa aparte). */
export default function PopIn({ children }: Props) {
  const scale = useRef(new Animated.Value(0)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.spring(scale, { toValue: 1, damping: 12, stiffness: 100, useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 1, duration: 300, useNativeDriver: true }),
    ]).start();
  }, [scale, opacity]);

  return <Animated.View style={{ transform: [{ scale }], opacity }}>{children}</Animated.View>;
}
