import React from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { StyleSheet } from 'react-native';
import { COLORS } from '../../src/constants/theme';
import RoadmapPlaceholder from '../../src/components/RoadmapPlaceholder';

export default function ProductManagerScreen() {
  const router = useRouter();

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <RoadmapPlaceholder
        icon="grid-outline"
        title="GESTOR DE PRODUCTOS"
        subtitle="Módulo extendido en roadmap"
        description={
          'La gestión avanzada (CSV, lotes e imágenes) no está montada en el runtime MVP actual.\nPor ahora usa el panel comercial básico disponible en Inicio.'
        }
        primaryActionLabel="IR AL PANEL PRINCIPAL"
        onPrimaryAction={() => router.push('/(main)/home')}
        secondaryActionLabel="VOLVER"
        onSecondaryAction={() => router.back()}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
});
