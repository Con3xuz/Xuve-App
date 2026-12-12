import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, Animated, Text, TouchableOpacity, ScrollView, ActivityIndicator, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '../../src/stores/authStore';
import { SPACING, BORDER_RADIUS, FONT_SIZE, type XuveColors } from '../../src/constants/theme';
import { useTheme } from '../../src/context/ThemeContext';

// --- Lazy imports: cada dashboard se carga SOLO cuando el rol lo requiere ---
const ClienteDashboard    = React.lazy(() => import('../../src/screens/ClienteDashboard'));
const ConductorDashboard  = React.lazy(() => import('../../src/screens/ConductorDashboard'));

// --- DEV: roles disponibles para previsualizar ---
const DEV_ROLES = [
  { id: 'cliente',    label: 'Cliente',    icon: 'person',     color: '#EE921A' },
  { id: 'conductor',  label: 'Conductor',  icon: 'car',        color: '#EE921A' },
  { id: 'repartidor', label: 'Repartidor', icon: 'bicycle',    color: '#2EA2E5' },
  { id: 'comercio',   label: 'Negocio',    icon: 'storefront', color: '#8B5CF6' },
  { id: 'medico',     label: 'Médico',     icon: 'medical',    color: '#2EA2E5' },
  { id: 'rent_owner', label: 'Rent',       icon: 'key',        color: '#8E71D6' },
] as const;

// --- Skeleton animado on-brand ---
function DashboardSkeleton() {
  const { colors } = useTheme();
  const sk = useMemo(() => makeSk(colors), [colors]);
  const opacity = useRef(new Animated.Value(0.3)).current;

  useEffect(() => {
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0.75, duration: 850, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.3,  duration: 850, useNativeDriver: true }),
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
        Este rol no tiene flujo operativo activo en la versión MVP actual.
      </Text>
    </View>
  );
}

function MaintenanceRoleDashboard({ role }: { role: string }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  return (
    <View style={styles.unsupportedContainer}>
      <View style={styles.unsupportedIconWrap}>
        <Ionicons name="construct-outline" size={48} color={colors.primary} />
      </View>
      <Text style={styles.unsupportedTitle}>MÓDULO EN MANTENIMIENTO</Text>
      <Text style={styles.unsupportedSubtitle}>Rol: {role || 'repartidor'}</Text>
      <Text style={styles.unsupportedDescription}>
        Este módulo está en mantenimiento temporalmente. Actualmente se encuentran activos los módulos de Cliente y Conductor.
      </Text>
    </View>
  );
}

// --- Selector de dashboard por rol ---
function RoleDashboard({ role }: { role: string }) {
  switch (role) {
    case 'conductor':
      return <ConductorDashboard />;
    case 'cliente':
    case 'admin':
    case 'admin_ops':
    case 'admin_kyc':
      return <ClienteDashboard />;
    case 'repartidor':
    case 'comercio':
    case 'medico':
    case 'rent_owner':
      return <MaintenanceRoleDashboard role={role} />;
    default:
      return <UnsupportedRoleDashboard role={role} />;
  }
}

function RoleSelectorScreen({
  switching,
  onSelectRole,
}: {
  switching: boolean;
  onSelectRole: (role: 'cliente' | 'conductor') => void;
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  return (
    <ScrollView contentContainerStyle={styles.selectorContainer} showsVerticalScrollIndicator={false}>
      <Text style={styles.selectorEyebrow}>BIENVENIDO A XUVE</Text>
      <Text style={styles.selectorTitle}>¿Cómo deseas ingresar?</Text>
      <Text style={styles.selectorSubtitle}>
        Elige tu modo de uso. Podrás cambiar entre Cliente y Conductor cuando quieras.
      </Text>

      <TouchableOpacity
        style={styles.selectorCard}
        disabled={switching}
        onPress={() => onSelectRole('cliente')}
      >
        <View style={[styles.selectorIcon, { backgroundColor: colors.primary + '1A' }]}>
          <Ionicons name="person" size={28} color={colors.primary} />
        </View>
        <View style={styles.selectorCardBody}>
          <Text style={styles.selectorCardTitle}>Cliente</Text>
          <Text style={styles.selectorCardDesc}>Solicita viajes, envíos y consulta tu historial</Text>
        </View>
        {switching ? (
          <ActivityIndicator size="small" color={colors.primary} />
        ) : (
          <Ionicons name="chevron-forward" size={20} color={colors.textSecondary} />
        )}
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.selectorCard}
        disabled={switching}
        onPress={() => onSelectRole('conductor')}
      >
        <View style={[styles.selectorIcon, { backgroundColor: colors.primary + '1A' }]}>
          <Ionicons name="car" size={28} color={colors.primary} />
        </View>
        <View style={styles.selectorCardBody}>
          <Text style={styles.selectorCardTitle}>Conductor</Text>
          <Text style={styles.selectorCardDesc}>Configura tu Pago Móvil y recibe solicitudes de viaje</Text>
        </View>
        {switching ? (
          <ActivityIndicator size="small" color={colors.primary} />
        ) : (
          <Ionicons name="chevron-forward" size={20} color={colors.textSecondary} />
        )}
      </TouchableOpacity>

      <View style={[styles.selectorCard, styles.selectorCardDisabled]}>
        <View style={[styles.selectorIcon, { backgroundColor: colors.border }]}>
          <Ionicons name="bicycle" size={28} color={colors.textLight} />
        </View>
        <View style={styles.selectorCardBody}>
          <View style={styles.selectorTitleRow}>
            <Text style={[styles.selectorCardTitle, { color: colors.textLight }]}>Repartidor</Text>
            <View style={styles.maintenancePill}>
              <Text style={styles.maintenancePillText}>En mantenimiento</Text>
            </View>
          </View>
          <Text style={styles.selectorCardDesc}>Módulo en mantenimiento temporalmente</Text>
        </View>
      </View>
    </ScrollView>
  );
}

// --- Selector rápido de modo (Cliente / Conductor) ---
function ModeSwitcherBar({
  activeRole,
  switching,
  onSelect,
}: {
  activeRole: string;
  switching: boolean;
  onSelect: (role: 'cliente' | 'conductor') => void;
}) {
  const { colors } = useTheme();
  const bar = useMemo(() => makeBar(colors), [colors]);

  return (
    <View style={bar.container}>
      <Text style={bar.label}>MODO</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={bar.scroll}>
        {(['cliente', 'conductor'] as const).map((r) => {
          const active = activeRole === r;
          const label = r === 'cliente' ? 'Cliente' : 'Conductor';
          const icon = r === 'cliente' ? 'person' : 'car';
          return (
            <TouchableOpacity
              key={r}
              disabled={switching}
              style={[bar.chip, active && { backgroundColor: colors.primary + '25', borderColor: colors.primary }]}
              onPress={() => {
                if (!active) onSelect(r);
              }}
            >
              <Ionicons name={icon} size={12} color={active ? colors.primary : colors.textLight} />
              <Text style={[bar.chipText, active && { color: colors.primary }]}>{label}</Text>
            </TouchableOpacity>
          );
        })}
        {switching && <ActivityIndicator size="small" color={colors.primary} style={{ marginLeft: 8 }} />}
      </ScrollView>
    </View>
  );
}

export default function HomeScreen() {
  const userRole = useAuthStore((s) => s.user?.role ?? 'cliente');
  const roleChosen = useAuthStore((s) => s.roleChosen);
  const switchRole = useAuthStore((s) => s.switchRole);
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [switching, setSwitching] = useState(false);

  const handleSelectRole = async (role: 'cliente' | 'conductor') => {
    setSwitching(true);
    try {
      await switchRole(role);
    } catch (error: any) {
      Alert.alert('Error', error?.message || 'No se pudo cambiar el rol');
    } finally {
      setSwitching(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {!roleChosen ? (
        <RoleSelectorScreen switching={switching} onSelectRole={handleSelectRole} />
      ) : (
        <>
          <ModeSwitcherBar
            activeRole={userRole}
            switching={switching}
            onSelect={handleSelectRole}
          />
          <Suspense fallback={<DashboardSkeleton />}>
            <RoleDashboard role={userRole} />
          </Suspense>
        </>
      )}
    </SafeAreaView>
  );
}

// ─── Styles ──────────────────────────────────────────────────────────────────

function makeStyles(colors: XuveColors) { return StyleSheet.create({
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
  selectorContainer: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.xl,
  },
  selectorEyebrow: {
    fontSize: FONT_SIZE.xs,
    fontWeight: '700',
    letterSpacing: 2,
    color: colors.primary,
    marginBottom: SPACING.xs,
  },
  selectorTitle: {
    fontSize: FONT_SIZE.xxl,
    fontWeight: 'bold',
    color: colors.text,
  },
  selectorSubtitle: {
    fontSize: FONT_SIZE.md,
    color: colors.textSecondary,
    marginTop: SPACING.xs,
    marginBottom: SPACING.xl,
    lineHeight: 21,
  },
  selectorCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    backgroundColor: colors.surface,
    borderRadius: BORDER_RADIUS.xxl,
    padding: SPACING.lg,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: SPACING.md,
  },
  selectorCardDisabled: {
    opacity: 0.6,
  },
  selectorIcon: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectorCardBody: {
    flex: 1,
  },
  selectorTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    flexWrap: 'wrap',
  },
  selectorCardTitle: {
    fontSize: FONT_SIZE.lg,
    fontWeight: '700',
    color: colors.text,
  },
  selectorCardDesc: {
    fontSize: FONT_SIZE.sm,
    color: colors.textSecondary,
    marginTop: 4,
    lineHeight: 18,
  },
  maintenancePill: {
    backgroundColor: colors.border,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: BORDER_RADIUS.full,
  },
  maintenancePillText: {
    fontSize: 10,
    fontWeight: '600',
    color: colors.textSecondary,
  },
}); }

function makeSk(colors: XuveColors) { return StyleSheet.create({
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
}); }

function makeBar(colors: XuveColors) { return StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: SPACING.xs,
  },
  label: {
    fontSize: 9,
    fontWeight: '800',
    color: colors.textLight,
    letterSpacing: 1,
    paddingHorizontal: SPACING.xs,
    paddingVertical: 2,
    borderRadius: BORDER_RADIUS.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  scroll: { gap: SPACING.xs, paddingVertical: 2 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 4,
    borderRadius: BORDER_RADIUS.full,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceHighlight,
  },
  chipText: {
    fontSize: FONT_SIZE.xs,
    fontWeight: '600',
    color: colors.textLight,
  },
}); }
