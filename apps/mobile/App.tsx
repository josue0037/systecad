import React, { useState } from 'react';
import { View } from 'react-native';
import { QueryClientProvider } from '@tanstack/react-query';
import { StatusBar } from 'expo-status-bar';
import { useAuthStore } from './src/store/auth-store';
import { queryClient } from './src/lib/queryClient';
import { LoginScreen } from './src/screens/LoginScreen';
import { Layout, Seccion } from './src/components/Layout';
import { DashboardScreen } from './src/screens/DashboardScreen';
import { NodosScreen } from './src/screens/NodosScreen';
import { CatalogoScreen } from './src/screens/CatalogoScreen';
import { InstanciasScreen } from './src/screens/InstanciasScreen';
import { EnlacesScreen } from './src/screens/EnlacesScreen';
import { ReportesScreen } from './src/screens/ReportesScreen';
import { UsuariosScreen } from './src/screens/UsuariosScreen';

function Pantalla({ seccion }: { seccion: Seccion }) {
  switch (seccion) {
    case 'dashboard':
      return <DashboardScreen />;
    case 'nodos':
      return <NodosScreen />;
    case 'catalogo':
      return <CatalogoScreen />;
    case 'instancias':
      return <InstanciasScreen />;
    case 'enlaces':
      return <EnlacesScreen />;
    case 'reportes':
      return <ReportesScreen />;
    case 'usuarios':
      return <UsuariosScreen />;
  }
}

export default function App() {
  const accessToken = useAuthStore((s) => s.accessToken);
  const status = useAuthStore((s) => s.status);
  const [seccion, setSeccion] = useState<Seccion>('dashboard');

  return (
    <QueryClientProvider client={queryClient}>
      <View style={{ flex: 1, backgroundColor: '#F4F6F9' }}>
        {status === 'loading' ? (
          <View style={{ flex: 1 }} />
        ) : accessToken ? (
          <Layout seccion={seccion} onSeccion={setSeccion}>
            <Pantalla seccion={seccion} />
          </Layout>
        ) : (
          <LoginScreen />
        )}
      </View>
      <StatusBar style="auto" />
    </QueryClientProvider>
  );
}