import React, { useState, useEffect, useMemo } from 'react';
import {
  View, Text, StyleSheet, ScrollView,
  TouchableOpacity, Alert, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { Button, Input } from '../components/ui';
import { SPACING, FONT_SIZE, BORDER_RADIUS, type XuveColors } from '../constants/theme';
import { useTheme } from '../context/ThemeContext';
import api from '../lib/api';
import { API_ROUTES } from '../lib/api-contract';
import { showServiceNotification } from '../utils/notifications';
import { getSafeErrorMessage } from '../utils/security';

type ServiceType = 'ride' | 'delivery';

interface ServiceTypeOption {
  id: ServiceType;
  label: string;
  icon: 'car' | 'bicycle';
  desc: string;
}

const SERVICE_TYPES: ServiceTypeOption[] = [
  { id: 'ride',     label: 'Ride',     icon: 'car',     desc: 'Transporte personal' },
  { id: 'delivery', label: 'Delivery', icon: 'bicycle', desc: 'Entrega de productos' },
];

interface LocationPoint { latitude: number; longitude: number; }

const serviceTypeMultiplier: Record<ServiceType, number> = { ride: 0.85, delivery: 0.6 };

function estimateFareUsd(origin: LocationPoint, dest: LocationPoint, type: ServiceType): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(dest.latitude  - origin.latitude);
  const dLon = toRad(dest.longitude - origin.longitude);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(origin.latitude)) * Math.cos(toRad(dest.latitude)) * Math.sin(dLon / 2) ** 2;
  const km = R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number(Math.max(1.5 + km * serviceTypeMultiplier[type], 2).toFixed(2));
}

export default function RequestServiceScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [serviceType, setServiceType]       = useState<ServiceType>('ride');
  const [pickupLocation, setPickupLocation] = useState<LocationPoint | null>(null);
  const [dropoffLocation]                   = useState<LocationPoint | null>(null);
  const [pickupReference, setPickupReference] = useState('');
  const [notes, setNotes]                   = useState('');
  const [loading, setLoading]               = useState(false);
  const [gettingLocation, setGettingLocation] = useState(false);

  useEffect(() => { getCurrentLocation(); }, []);

  const getCurrentLocation = async () => {
    setGettingLocation(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permiso requerido', 'Necesitamos acceso a tu ubicación para solicitar servicios.');
        return;
      }
      const loc = await Location.getCurrentPositionAsync({});
      setPickupLocation({ latitude: loc.coords.latitude, longitude: loc.coords.longitude });
    } catch {
      Alert.alert('Error', 'No se pudo obtener tu ubicación.');
    } finally {
      setGettingLocation(false);
    }
  };

  const handleRequestService = async () => {
    if (!pickupLocation) { Alert.alert('Error', 'Se requiere tu ubicación actual.'); return; }
    if (pickupReference.trim().length < 4) {
      Alert.alert('Error', 'Agrega una referencia válida para el punto de recogida.');
      return;
    }
    setLoading(true);
    try {
      const destination = dropoffLocation ?? pickupLocation;
      const response = await api.post(API_ROUTES.services.request, {
        service_type: serviceType,
        pickup_lat: pickupLocation.latitude,
        pickup_lng: pickupLocation.longitude,
        dropoff_lat: destination.latitude,
        dropoff_lng: destination.longitude,
        pickup_address: 'Ubicación actual',
        dropoff_address: dropoffLocation ? 'Destino seleccionado' : 'Mismo punto de origen',
        pickup_reference: pickupReference.trim(),
        pickup_pin_confirmed: true,
        estimated_fare: estimateFareUsd(pickupLocation, destination, serviceType),
        notes: notes.trim() || null,
      });
      showServiceNotification('requested');
      Alert.alert('Servicio Solicitado', 'Tu solicitud ha sido enviada. Buscando proveedores cercanos...', [
        { text: 'Ver Estado', onPress: () => router.push(`/service/${response.data.service_id}`) },
      ]);
    } catch (error: any) {
      Alert.alert(
        'Error',
        getSafeErrorMessage(error, 'No se pudo solicitar el servicio', {
          400: 'Revisa los datos del servicio e inténtalo de nuevo.',
          402: 'Saldo insuficiente para solicitar el servicio.',
          409: 'No se pudo crear la solicitud porque cambió su estado.',
          422: 'Revisa las ubicaciones y notas del servicio.',
        })
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
            <Ionicons name="arrow-back" size={24} color={colors.text} />
          </TouchableOpacity>
          <Text style={styles.title}>Solicitar Servicio</Text>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>¿Qué necesitas?</Text>
          <View style={styles.serviceTypes}>
            {SERVICE_TYPES.map((type) => (
              <TouchableOpacity
                key={type.id}
                style={[styles.serviceTypeCard, serviceType === type.id && styles.serviceTypeCardActive]}
                onPress={() => setServiceType(type.id)}
              >
                <Ionicons name={type.icon} size={24} color={serviceType === type.id ? colors.primary : colors.textSecondary} />
                <Text style={[styles.serviceTypeLabel, serviceType === type.id && styles.serviceTypeLabelActive]}>{type.label}</Text>
                <Text style={styles.serviceTypeDesc}>{type.desc}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Ubicación</Text>
          <View style={styles.locationCard}>
            <Ionicons name="location" size={20} color={colors.primary} />
            <View style={styles.locationInfo}>
              <Text style={styles.locationLabel}>Punto de recogida</Text>
              <Text style={styles.locationText}>
                {pickupLocation ? `${pickupLocation.latitude.toFixed(4)}, ${pickupLocation.longitude.toFixed(4)}` : 'Obteniendo ubicación...'}
              </Text>
            </View>
            <TouchableOpacity onPress={getCurrentLocation} disabled={gettingLocation}>
              {gettingLocation
                ? <ActivityIndicator size="small" color={colors.primary} />
                : <Ionicons name="refresh" size={20} color={colors.primary} />}
            </TouchableOpacity>
          </View>

          {serviceType === 'ride' && (
            <View style={styles.locationCard}>
              <Ionicons name="flag" size={20} color={colors.secondary} />
              <View style={styles.locationInfo}>
                <Text style={styles.locationLabel}>Destino (opcional)</Text>
                <Text style={styles.locationText}>
                  {dropoffLocation ? `${dropoffLocation.latitude.toFixed(4)}, ${dropoffLocation.longitude.toFixed(4)}` : 'Sin destino específico'}
                </Text>
              </View>
            </View>
          )}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Referencia de recogida</Text>
          <Input
            placeholder="Ej: frente a la panadería, portón gris"
            value={pickupReference}
            onChangeText={setPickupReference}
          />
          <Text style={styles.helperText}>Campo obligatorio para ayudar al conductor a ubicarte.</Text>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Notas adicionales</Text>
          <Input placeholder="Ej: Urgente, equipaje grande, etc." value={notes} onChangeText={setNotes} multiline numberOfLines={3} style={styles.notesInput} />
        </View>

        <View style={styles.buttonContainer}>
          <Button title="SOLICITAR SERVICIO" onPress={handleRequestService} loading={loading} disabled={!pickupLocation} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function makeStyles(colors: XuveColors) {
  return StyleSheet.create({
    container:              { flex: 1, backgroundColor: colors.background },
    scrollContent:          { padding: SPACING.md, backgroundColor: colors.background },
    header:                 { flexDirection: 'row', alignItems: 'center', marginBottom: SPACING.lg },
    backButton:             { marginRight: SPACING.md },
    title:                  { fontSize: FONT_SIZE.xl, fontWeight: 'bold', color: colors.text },
    section:                { marginBottom: SPACING.xl },
    sectionTitle:           { fontSize: FONT_SIZE.lg, fontWeight: '600', color: colors.text, marginBottom: SPACING.md },
    serviceTypes:           { flexDirection: 'row', gap: SPACING.md },
    serviceTypeCard:        { flex: 1, backgroundColor: colors.surface, borderRadius: BORDER_RADIUS.md, padding: SPACING.md, alignItems: 'center', borderWidth: 2, borderColor: 'transparent' },
    serviceTypeCardActive:  { borderColor: colors.primary, backgroundColor: colors.primary + '15' },
    serviceTypeLabel:       { fontSize: FONT_SIZE.md, fontWeight: '600', color: colors.textSecondary, marginTop: SPACING.sm },
    serviceTypeLabelActive: { color: colors.primary },
    serviceTypeDesc:        { fontSize: FONT_SIZE.sm, color: colors.textLight, textAlign: 'center', marginTop: SPACING.xs },
    locationCard:           { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderRadius: BORDER_RADIUS.md, padding: SPACING.md, marginBottom: SPACING.md, borderWidth: 1, borderColor: colors.border },
    locationInfo:           { flex: 1, marginLeft: SPACING.md },
    locationLabel:          { fontSize: FONT_SIZE.sm, color: colors.textSecondary, marginBottom: SPACING.xs },
    locationText:           { fontSize: FONT_SIZE.md, color: colors.text },
    helperText:             { marginTop: SPACING.xs, fontSize: FONT_SIZE.sm, color: colors.textLight },
    notesInput:             { height: 80, textAlignVertical: 'top' },
    buttonContainer:        { marginTop: SPACING.xl },
  });
}
