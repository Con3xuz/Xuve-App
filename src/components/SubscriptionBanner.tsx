import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Platform,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { BORDER_RADIUS, FONT_SIZE, SPACING, type XuveColors } from '../constants/theme';
import { useTheme } from '../context/ThemeContext';
import { useAuthStore } from '../stores/authStore';
import { useSubscriptionStore } from '../stores/subscriptionStore';
import { requiresSubscription } from '../entities/user';
import { walletApi, type SubscriptionStatus } from '../api/wallet';
import { getSafeErrorMessage } from '../utils/security';

interface SubscriptionBannerProps {
  accentColor?: string;
}

export function SubscriptionBanner({ accentColor }: SubscriptionBannerProps) {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { user, refreshUser } = useAuthStore();
  const { expiredAlertMessage, revision, setExpiredAlert, notifyChanged } = useSubscriptionStore();

  const [status, setStatus] = useState<SubscriptionStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [activating, setActivating] = useState(false);

  const isPartner = requiresSubscription(user?.role);

  const loadSubscription = useCallback(async () => {
    if (!isPartner) return;
    try {
      const data = await walletApi.getSubscription();
      setStatus(data);
      if (data.is_active && expiredAlertMessage) {
        setExpiredAlert(null);
      }
    } catch {
      // Ignore silent fetch errors
    } finally {
      setLoading(false);
    }
  }, [expiredAlertMessage, isPartner, setExpiredAlert]);

  useEffect(() => {
    loadSubscription();
  }, [loadSubscription, revision, user?.role]);

  if (!isPartner) return null;

  const isActive = Boolean(status?.is_active) && !expiredAlertMessage;
  const effectiveAccent = accentColor || colors.primary;

  const handleActivate = async () => {
    setActivating(true);
    try {
      const result = (await walletApi.activateSubscription()) as { message?: string };
      notifyChanged();
      await Promise.all([loadSubscription(), refreshUser()]);
      const successMsg = result?.message || 'Pase de socio activado por 24 horas.';
      if (Platform.OS === 'web') {
        window.alert(successMsg);
      } else {
        Alert.alert('Pase activado', successMsg);
      }
    } catch (error: unknown) {
      const msg = getSafeErrorMessage(error, 'No se pudo activar el pase de socio.');
      const httpStatus = (error as { response?: { status?: number } })?.response?.status;
      if (Platform.OS === 'web') {
        window.alert(msg);
      } else if (httpStatus === 400) {
        Alert.alert('Saldo insuficiente', msg, [
          { text: 'Cancelar', style: 'cancel' },
          { text: 'Ir a Billetera', onPress: () => router.push('/(main)/wallet') },
        ]);
      } else {
        Alert.alert('Error', msg);
      }
    } finally {
      setActivating(false);
    }
  };

  if (loading && !status) {
    return (
      <View style={styles.bannerNeutral}>
        <ActivityIndicator size="small" color={effectiveAccent} />
        <Text style={styles.neutralText}>Verificando pase operativo...</Text>
      </View>
    );
  }

  const remainingHours = status?.remaining_hours ?? 0;
  const planLabel =
    status?.plan_code === 'welcome_trial_7d' ? 'Prueba gratuita 7 días' : 'Pase operativo 24h';

  return (
    <View
      style={[
        styles.banner,
        isActive
          ? { backgroundColor: colors.success + '14', borderColor: colors.success + '45' }
          : { backgroundColor: colors.error + '16', borderColor: colors.error + '50' },
      ]}
    >
      <View style={styles.leftCol}>
        <View style={styles.titleRow}>
          <Ionicons
            name={isActive ? 'shield-checkmark' : 'alert-circle'}
            size={18}
            color={isActive ? colors.success : colors.error}
          />
          <Text style={[styles.title, { color: isActive ? colors.success : colors.error }]}>
            {isActive ? `${planLabel} activo` : 'Pase operativo vencido'}
          </Text>
        </View>
        <Text style={styles.subtitle}>
          {expiredAlertMessage
            ? expiredAlertMessage
            : isActive
              ? `Te quedan ${remainingHours.toFixed(1)} horas para operar.`
              : status?.can_claim_trial
                ? 'Activa tu prueba gratuita o pase de 24h por $1.'
                : 'Activa tu pase de 24h por $1 USD desde tu Wallet para recibir y gestionar servicios.'}
        </Text>
      </View>

      <TouchableOpacity
        style={[
          styles.button,
          { backgroundColor: isActive ? effectiveAccent : colors.error },
          activating && { opacity: 0.65 },
        ]}
        onPress={handleActivate}
        disabled={activating}
      >
        {activating ? (
          <ActivityIndicator size="small" color="#FFFFFF" />
        ) : (
          <Text style={styles.buttonText}>
            {isActive ? 'Extender +24h ($1)' : 'Activar 24h por $1'}
          </Text>
        )}
      </TouchableOpacity>
    </View>
  );
}

function makeStyles(colors: XuveColors) {
  return StyleSheet.create({
    bannerNeutral: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      padding: SPACING.sm + 2,
      borderRadius: BORDER_RADIUS.lg,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      marginBottom: SPACING.md,
    },
    neutralText: {
      fontSize: FONT_SIZE.xs,
      color: colors.textSecondary,
    },
    banner: {
      borderRadius: BORDER_RADIUS.xl,
      borderWidth: 1,
      padding: SPACING.md,
      marginBottom: SPACING.md,
      gap: SPACING.sm,
    },
    leftCol: {
      gap: 4,
    },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.xs + 2,
    },
    title: {
      fontSize: FONT_SIZE.sm,
      fontWeight: '700',
    },
    subtitle: {
      fontSize: FONT_SIZE.xs,
      color: colors.textSecondary,
      lineHeight: 17,
    },
    button: {
      alignSelf: 'flex-start',
      paddingHorizontal: SPACING.md,
      paddingVertical: SPACING.sm,
      borderRadius: BORDER_RADIUS.lg,
      minHeight: 36,
      justifyContent: 'center',
      alignItems: 'center',
    },
    buttonText: {
      color: '#FFFFFF',
      fontSize: FONT_SIZE.xs,
      fontWeight: '700',
      letterSpacing: 0.4,
    },
  });
}
