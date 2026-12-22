import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BORDER_RADIUS, FONT_SIZE, SPACING } from '../constants/theme';
import {
  normalizeMarketOrderStatus,
  normalizeServiceStatus,
  type CanonicalMarketOrderStatus,
  type CanonicalServiceStatus,
} from '../lib/api-contract';

export interface StatusMeta {
  label: string;
  color: string;
  icon: string;
}

export const SERVICE_STATUS_META: Record<CanonicalServiceStatus, StatusMeta> = {
  solicitado: { label: 'Solicitado', color: '#EE921A', icon: 'search' },
  asignado: { label: 'Asignado', color: '#2EA2E5', icon: 'car' },
  conductor_llego: { label: 'Conductor llegó', color: '#2EA2E5', icon: 'location' },
  en_curso: { label: 'En curso', color: '#8E71D6', icon: 'navigate' },
  pending_release: { label: 'Pago pendiente', color: '#C56A3E', icon: 'wallet' },
  en_disputa_cobro: { label: 'En disputa', color: '#F36356', icon: 'warning' },
  finalizado: { label: 'Finalizado', color: '#4AB074', icon: 'checkmark-circle' },
  cancelado: { label: 'Cancelado', color: '#F36356', icon: 'close-circle' },
};

export const ORDER_STATUS_META: Record<CanonicalMarketOrderStatus, StatusMeta> = {
  creada: { label: 'Pendiente', color: '#EE921A', icon: 'time' },
  aceptada: { label: 'Aceptada · Espera pago', color: '#2EA2E5', icon: 'card' },
  pagado_comercio: { label: 'Pago confirmado', color: '#4AB074', icon: 'checkmark-circle' },
  preparando: { label: 'Preparando', color: '#F97316', icon: 'restaurant' },
  recogida: { label: 'En camino', color: '#2EA2E5', icon: 'bicycle' },
  entregada: { label: 'Entregada', color: '#4AB074', icon: 'bag-check' },
  completada: { label: 'Completada', color: '#4AB074', icon: 'checkmark-done-circle' },
  cancelada: { label: 'Cancelada', color: '#F36356', icon: 'close-circle' },
  en_disputa: { label: 'En disputa', color: '#F36356', icon: 'warning' },
};

export function getServiceStatusMeta(status: string | null | undefined): StatusMeta {
  return SERVICE_STATUS_META[normalizeServiceStatus(status)];
}

export function getOrderStatusMeta(status: string | null | undefined): StatusMeta {
  return ORDER_STATUS_META[normalizeMarketOrderStatus(status)];
}

interface StatusBadgeProps {
  status: string | null | undefined;
  kind?: 'service' | 'order';
  showIcon?: boolean;
}

export function StatusBadge({
  status,
  kind = 'service',
  showIcon = true,
}: StatusBadgeProps) {
  const meta = kind === 'order' ? getOrderStatusMeta(status) : getServiceStatusMeta(status);
  return (
    <View style={[styles.badge, { backgroundColor: meta.color + '20' }]}>
      {showIcon && <Ionicons name={meta.icon as any} size={12} color={meta.color} />}
      <Text style={[styles.text, { color: meta.color }]}>{meta.label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 3,
    borderRadius: BORDER_RADIUS.full,
    alignSelf: 'flex-start',
  },
  text: {
    fontSize: FONT_SIZE.xs,
    fontWeight: '700',
  },
});
