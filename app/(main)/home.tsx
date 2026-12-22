import React, { Suspense, useEffect, useMemo, useRef } from 'react';
import { StyleSheet, View, Animated, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '../../src/stores/authStore';
import { SPACING, BORDER_RADIUS, FONT_SIZE, type XuveColors } from '../../src/constants/theme';
import { useTheme } from '../../src/context/ThemeContext';

const ClienteDashboard = React.lazy(() => import('../../src/screens/ClienteDashboard'));
const ConductorDashboard = React.lazy(() => import('../../src/screens/ConductorDashboard'));
const RepartidorDashboard = React.lazy(() => import('../../src/screens/RepartidorDashboard'));
const ComercialDashboard = React.lazy(() => import('../../src/screens/ComercialDashboard'));
const MedicoDashboard = React.lazy(() => import('../../src/screens/MedicoDashboard'));
const RentOwnerDashboard = React.lazy(() => import('../../src/screens/RentOwnerDashboard'));

function DashboardSkeleton() {
  const { colors } = useTheme();
  const sk = useMemo(() => makeSk(colors), [colors]);
  const opacity = useRef(new Animated.Value(0.3)).current;

  useEffect(() => {
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0.75, duration: 850, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.3, duration: 850, useNativeDriver: true }),
      ])
    );
    pulse.start();
    return () => pulse.stop();
  }, [opacity]);

  return (
    <View style={sk.container}>
      <Animated.View style={[sk.header, { opacity }]}>
        <View style={sk.avatar} />
        <View style={sk.headerInfo}>
          <View style={sk.nameLine} />
          <View style={sk.balanceLine} />
        </View>
        <View style={sk.iconBtn} />
        <View style={sk.iconBtn} />
      </Animated.View>
      <Animated.View style={[sk.tabRow, { opacity }]}>
        {[68, 52, 72, 56, 60, 48].map((w, i) => (
          <View key={i} style={[sk.tab, { width: w }]} />
        ))}
      </Animated.View>
      <Animated.View style={[sk.mapBlock, { opacity }]} />
      <Animated.View style={[sk.card, { opacity }]} />
      <Animated.View style={[sk.card, { opacity, width: '80%' }]} />
      <Animated.View style={[sk.card, { opacity, width: '65%' }]} />
    </View>
  );
}

function UnsupportedRoleDashboard({ role }: { role: string }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  return (
    <View style={styles.unsupportedContainer}>
      <View style={styles.unsupportedIconWrap}>
        <Ionicons name="construct-outline" size={48} color={colors.textLight} />
      </View>
      <Text style={styles.unsupportedTitle}>ROL NO SOPORTADO EN MVP</Text>
      <Text style={styles.unsupportedSubtitle}>Rol detectado: {role || 'desconocido'}</Text>
      <Text style={styles.unsupportedDescription}>
        Este rol no tiene flujo operativo activo en la versión MVP actual. Puedes cambiar tu modo de uso desde Perfil.
      </Text>
    </View>
  );
}

function RoleDashboard({ role }: { role: string }) {
  switch (role) {
    case 'conductor':
      return <ConductorDashboard />;
    case 'repartidor':
      return <RepartidorDashboard />;
    case 'comercio':
      return <ComercialDashboard />;
    case 'medico':
      return <MedicoDashboard />;
    case 'rent_owner':
      return <RentOwnerDashboard />;
    case 'cliente':
    case 'admin':
    case 'admin_ops':
    case 'admin_kyc':
      return <ClienteDashboard />;
    default:
      return <UnsupportedRoleDashboard role={role} />;
  }
}

export default function HomeScreen() {
  const userRole = useAuthStore((s) => s.user?.role ?? 'cliente');
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <Suspense fallback={<DashboardSkeleton />}>
        <RoleDashboard role={userRole} />
      </Suspense>
    </SafeAreaView>
  );
}

function makeStyles(colors: XuveColors) {
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },
    unsupportedContainer: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: SPACING.lg,
      backgroundColor: colors.background,
    },
    unsupportedIconWrap: {
      width: 96,
      height: 96,
      borderRadius: 48,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      marginBottom: SPACING.lg,
    },
    unsupportedTitle: {
      fontSize: FONT_SIZE.xl,
      fontWeight: 'bold',
      color: colors.text,
      letterSpacing: 1,
    },
    unsupportedSubtitle: {
      marginTop: SPACING.xs,
      fontSize: FONT_SIZE.sm,
      color: colors.primary,
      fontWeight: '600',
    },
    unsupportedDescription: {
      marginTop: SPACING.md,
      textAlign: 'center',
      fontSize: FONT_SIZE.md,
      color: colors.textSecondary,
      lineHeight: 22,
    },
  });
}

function makeSk(colors: XuveColors) {
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
      paddingHorizontal: SPACING.md,
      paddingTop: SPACING.md,
      gap: SPACING.md,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      paddingVertical: SPACING.xs,
    },
    avatar: {
      width: 44,
      height: 44,
      borderRadius: BORDER_RADIUS.full,
      backgroundColor: colors.surface,
    },
    headerInfo: { flex: 1, gap: SPACING.xs },
    nameLine: { height: 14, width: 130, borderRadius: BORDER_RADIUS.sm, backgroundColor: colors.surface },
    balanceLine: { height: 11, width: 85, borderRadius: BORDER_RADIUS.sm, backgroundColor: colors.surfaceHighlight },
    iconBtn: { width: 36, height: 36, borderRadius: BORDER_RADIUS.md, backgroundColor: colors.surface },
    tabRow: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm, paddingVertical: SPACING.xs },
    tab: { height: 32, borderRadius: BORDER_RADIUS.full, backgroundColor: colors.surface },
    mapBlock: { height: 190, borderRadius: BORDER_RADIUS.xl, backgroundColor: colors.surface },
    card: { height: 72, borderRadius: BORDER_RADIUS.lg, backgroundColor: colors.surface },
  });
}
