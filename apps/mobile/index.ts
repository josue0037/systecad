// Primero: en la app nativa instala localStorage antes de que arranquen los stores.
import './src/plataforma/instalar';
import { registerRootComponent } from 'expo';
import { createElement, type ComponentType } from 'react';
import MarcoSeguro from './src/plataforma/MarcoSeguro';

import { esBeta } from './src/beta/catalogo';

// La beta web (EXPO_PUBLIC_MODO=beta) arranca solo el lienzo; la app completa
// no se ejecuta ahí, así que su login, API y pantallas de administración no corren.
const Raiz: ComponentType = esBeta ? require('./src/beta/BetaConEntrada').default : require('./App').default;

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(() => createElement(MarcoSeguro, null, createElement(Raiz)));
