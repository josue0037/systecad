import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated } from 'react-native';

/** Opacidad animada para un LED. Con "reducir movimiento" no parpadea:
 *  devuelve `reducir` para que el LED se marque con un anillo. */
export function useParpadeo(parpadeo: 'no' | 'lento' | 'rapido') {
  const [reducir, setReducir] = useState(false);
  const opacity = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    let activo = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(value => { if (activo) setReducir(value); });
    const listener = AccessibilityInfo.addEventListener('reduceMotionChanged', setReducir);
    return () => { activo = false; listener.remove(); };
  }, []);
  useEffect(() => {
    opacity.stopAnimation();
    if (reducir || parpadeo === 'no') { opacity.setValue(1); return; }
    const duration = parpadeo === 'rapido' ? 280 : 750;
    const animacion = Animated.loop(Animated.sequence([
      Animated.timing(opacity, { toValue: 0.25, duration, useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 1, duration, useNativeDriver: true }),
    ]));
    animacion.start();
    return () => animacion.stop();
  }, [parpadeo, reducir, opacity]);
  return { opacity, reducir };
}
