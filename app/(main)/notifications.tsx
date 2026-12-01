import React from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { StyleSheet } from 'react-native';
import { COLORS } from '../../src/constants/theme';
import RoadmapPlaceholder from '../../src/components/RoadmapPlaceholder';

export default function NotificationsScreen() {
  const router = useRouter();

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <RoadmapPlaceholder
        icon="notifications-outline"
        title="NOTIFICACIONES"
        subtitle="Módulo en roadmap"
        description="El centro de notificaciones push/in-app aún no está habilitado en el MVP técnico actual."
        primaryActionLabel="IR AL INICIO"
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
