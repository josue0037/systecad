import React from 'react';
import { Image, View } from 'react-native';
import { iconoEquipoPorClave, esUrlSvgPersonalizado } from './catalogo-iconos';

export interface IconoEquipoProps {
  /** Clave estándar o URL HTTPS a un SVG personalizado. */
  valor?: string | null;
  size?: number;
  color?: string;
  strokeWidth?: number;
  accessibilityLabel?: string;
}

export function IconoEquipo({ valor, size = 24, color = '#334155', strokeWidth = 1.8, accessibilityLabel }: IconoEquipoProps) {
  if (esUrlSvgPersonalizado(valor)) {
    return <Image source={{ uri: valor! }} accessibilityLabel={accessibilityLabel ?? 'Icono personalizado'} style={{ width: size, height: size }} resizeMode="contain" />;
  }
  const { Icono, nombre } = iconoEquipoPorClave(valor);
  return <View accessibilityLabel={accessibilityLabel ?? nombre} style={{ width: size, height: size }}>
    <Icono size={size} color={color} strokeWidth={strokeWidth} />
  </View>;
}
