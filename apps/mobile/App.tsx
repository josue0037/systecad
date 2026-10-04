import CatalogScreen from './src/topology-app/screens/CatalogScreen';
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { QueryClientProvider } from '@tanstack/react-query';
import { StatusBar } from 'expo-status-bar';
import { useAuthStore } from './src/store/auth-store';
import { useEstructuraStore } from './src/store/estructura-store';
import { queryClient } from './src/lib/queryClient';
import { LoginScreen } from './src/screens/LoginScreen';
import { Layout, Seccion } from './src/components/Layout';
import { DashboardScreen } from './src/screens/DashboardScreen';
import { NodosScreen } from './src/screens/NodosScreen';
import { EnlacesScreen } from './src/screens/EnlacesScreen';
import { ReportesScreen } from './src/screens/ReportesScreen';
import { UsuariosScreen } from './src/screens/UsuariosScreen';
import { EstructuraScreen } from './src/screens/EstructuraScreen';
import { Nodo } from './src/api/resources';

function Pantalla({
  seccion,
  onEstructura,
  onVolverEstructura,
  onIrCatalogo,
}: {
  seccion: Seccion;
  onEstructura: (n: Nodo) => void;
  onVolverEstructura: () => void;
  onIrCatalogo: () => void;
}) {
  switch (seccion) {
    case 'catalogo':
      return <CatalogScreen />;
    case 'dashboard':
      return <DashboardScreen />;
    case 'nodos':
      return <NodosScreen onEstructura={onEstructura} />;
    case 'enlaces':
      return <EnlacesScreen />;
    case 'reportes':
      return <ReportesScreen />;
    case 'usuarios':
      return <UsuariosScreen />;
    case 'estructura':
      return <EstructuraScreen onVolver={onVolverEstructura} onIrCatalogo={onIrCatalogo} />;
  }
}

export default function App() {
  const accessToken = useAuthStore((s) => s.accessToken);
  const status = useAuthStore((s) => s.status);
  const [seccion, setSeccion] = useState<Seccion>('dashboard');

  const nodoEstructura = useEstructuraStore((s) => s.nodo);

  // Si no hay nodo cargado, el lienzo de estructura no debe mostrarse.
  useEffect(() => {
    if (seccion === 'estructura' && !nodoEstructura) setSeccion('nodos');
  }, [seccion, nodoEstructura]);

  const onEstructura = (n: Nodo) => {
    useEstructuraStore.getState().abrir(n);
    setSeccion('estructura');
  };
  const onVolverEstructura = () => {
    useEstructuraStore.getState().cerrar();
    setSeccion('nodos');
  };

  return (
    <QueryClientProvider client={queryClient}>
      <View style={{ flex: 1, backgroundColor: '#F8FAFC' }}>
        {status === 'loading' ? (
          <View style={{ flex: 1 }} />
        ) : accessToken ? (
          <Layout seccion={seccion} onSeccion={setSeccion}>
            <Pantalla
              seccion={seccion}
              onEstructura={onEstructura}
              onVolverEstructura={onVolverEstructura}
              onIrCatalogo={() => setSeccion('catalogo')}
            />
          </Layout>
        ) : (
          <LoginScreen />
        )}
      </View>
      <StatusBar style="auto" />
    </QueryClientProvider>
  );
}
