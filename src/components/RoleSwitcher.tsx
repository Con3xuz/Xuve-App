import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, Alert, Platform } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { BORDER_RADIUS, FONT_SIZE, SPACING, type XuveColors } from '../constants/theme';
import { useTheme } from '../context/ThemeContext';
import { useAuthStore } from '../stores/authStore';
import type { SelfServiceRole } from '../entities/user';

interface RoleOption {
  id: SelfServiceRole;
  label: string;
  desc: string;
  icon: string;
  getColor: (c: XuveColors) => string;
}

const ROLE_OPTIONS: RoleOption[] = [
  {
    id: 'cliente',
    label: 'Cliente',
    desc: 'Viajes y Market',
    icon: 'person',
    getColor: (c) => c.roleUser,
  },
  {
    id: 'conductor',
    label: 'Conductor',
    desc: 'Ofrece viajes',
    icon: 'car',
    getColor: (c) => c.roleDriver,
  },
  {
    id: 'repartidor',
    label: 'Repartidor',
    desc: 'Delivery Market',
    icon: 'bicycle',
    getColor: (c) => c.roleDelivery,
  },
  {
    id: 'comercio',
    label: 'Comercio',
    desc: 'Gestiona tu tienda',
    icon: 'storefront',
    getColor: (c) => c.roleCommerce,
  },
];

export function RoleSwitcher() {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { user, roles, switchRole } = useAuthStore();
  const [switchingTo, setSwitchingTo] = useState<SelfServiceRole | null>(null);

  const activeRole = user?.role || 'cliente';

  const handleSelectRole = async (target: SelfServiceRole) => {
    if (target === activeRole || switchingTo) return;
    setSwitchingTo(target);
    try {
      await switchRole(target);
      router.replace('/(main)/home');
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'No se pudo cambiar de rol';
      if (Platform.OS === 'web') {
        window.alert(msg);
      } else {
        Alert.alert('Error', msg);
      }
    } finally {
      setSwitchingTo(null);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <Text style={styles.title}>CAMBIAR MODO DE USO</Text>
        <Text style={styles.subtitle}>Opera con una sola cuenta</Text>
      </View>

      <View style={styles.grid}>
        {ROLE_OPTIONS.map((item) => {
          const isActive = activeRole === item.id;
          const isUnlocked = roles.includes(item.id);
          const roleColor = item.getColor(colors);
          const isBusy = switchingTo === item.id;

          return (
            <TouchableOpacity
              key={item.id}
              style={[
                styles.card,
                isActive && { borderColor: roleColor, borderWidth: 2, backgroundColor: roleColor + '12' },
              ]}
              onPress={() => handleSelectRole(item.id)}
              disabled={Boolean(switchingTo) || isActive}
              activeOpacity={0.75}
            >
              <View style={styles.cardTop}>
                <View style={[styles.iconWrap, { backgroundColor: roleColor + '20' }]}>
                  {isBusy ? (
                    <ActivityIndicator size="small" color={roleColor} />
                  ) : (
                    <Ionicons name={item.icon as any} size={20} color={roleColor} />
                  )}
                </View>
                {isActive ? (
                  <View style={[styles.badge, { backgroundColor: roleColor }]}>
                    <Text style={styles.badgeText}>Activo</Text>
                  </View>
                ) : isUnlocked ? (
                  <View style={styles.unlockedBadge}>
                    <Text style={styles.unlockedText}>Listo</Text>
                  </View>
                ) : null}
              </View>
              <Text style={[styles.label, isActive && { color: roleColor }]}>{item.label}</Text>
              <Text style={styles.desc}>{item.desc}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

function makeStyles(colors: XuveColors) {
  return StyleSheet.create({
    container: {
      backgroundColor: colors.surface,
      borderRadius: BORDER_RADIUS.xl,
      borderWidth: 1,
      borderColor: colors.border,
      padding: SPACING.md,
      marginBottom: SPACING.md,
    },
    headerRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: SPACING.sm + 2,
    },
    title: {
      fontSize: FONT_SIZE.xs,
      fontWeight: '700',
      color: colors.textSecondary,
      letterSpacing: 1,
    },
    subtitle: {
      fontSize: FONT_SIZE.xs,
      color: colors.textLight,
    },
    grid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: SPACING.sm,
    },
    card: {
      width: '48%',
      flexGrow: 1,
      flexBasis: '46%',
      backgroundColor: colors.surfaceHighlight,
      borderRadius: BORDER_RADIUS.lg,
      borderWidth: 1,
      borderColor: colors.border,
      padding: SPACING.sm + 2,
    },
    cardTop: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: SPACING.xs + 2,
    },
    iconWrap: {
      width: 36,
      height: 36,
      borderRadius: 18,
      justifyContent: 'center',
      alignItems: 'center',
    },
    badge: {
      paddingHorizontal: SPACING.sm,
      paddingVertical: 2,
      borderRadius: BORDER_RADIUS.full,
    },
    badgeText: {
      fontSize: 10,
      fontWeight: '700',
      color: '#FFFFFF',
    },
    unlockedBadge: {
      paddingHorizontal: SPACING.sm,
      paddingVertical: 2,
      borderRadius: BORDER_RADIUS.full,
      backgroundColor: colors.border,
    },
    unlockedText: {
      fontSize: 10,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    label: {
      fontSize: FONT_SIZE.md,
      fontWeight: '700',
      color: colors.text,
    },
    desc: {
      fontSize: FONT_SIZE.xs,
      color: colors.textLight,
      marginTop: 2,
    },
  });
}
