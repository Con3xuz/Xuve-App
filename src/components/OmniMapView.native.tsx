import React, { useEffect, useMemo, useRef } from 'react';
import { View, StyleSheet } from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';
import { WebView } from 'react-native-webview';
import { COLORS, BORDER_RADIUS } from '../constants/theme';
import {
  buildLeafletMapHtml,
  parseMapMessagePayload,
  type MapLocation,
  type PinTarget,
} from './leafletMapHtml';

const GOOGLE_MAPS_KEY = (process.env.EXPO_PUBLIC_GOOGLE_MAPS_KEY || '').trim();
const HAS_GOOGLE_MAPS_KEY =
  Boolean(GOOGLE_MAPS_KEY) && !GOOGLE_MAPS_KEY.startsWith('pega-aqui');

const MERIDA_CENTER = {
  latitude: 8.5957,
  longitude: -71.1437,
  latitudeDelta: 0.025,
  longitudeDelta: 0.025,
};

interface OmniMapViewProps {
  origin?: MapLocation | null;
  destination?: MapLocation | null;
  onMapPress?: (location: MapLocation) => void;
  onOriginDragEnd?: (location: MapLocation) => void;
  onDestinationDragEnd?: (location: MapLocation) => void;
  activePinTarget?: PinTarget;
  style?: any;
  showUserLocation?: boolean;
  routeCoordinates?: MapLocation[];
  userLocation?: { latitude: number; longitude: number } | null;
}

const darkMapStyle = [
  { elementType: 'geometry', stylers: [{ color: '#1d1d1d' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#8ec3b9' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#1a3646' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#304a50' }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#255763' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#17263c' }] },
  { featureType: 'poi', elementType: 'geometry', stylers: [{ color: '#283d32' }] },
  { featureType: 'transit', elementType: 'geometry', stylers: [{ color: '#2f3948' }] },
];

export default function OmniMapView({
  origin,
  destination,
  onMapPress,
  onOriginDragEnd,
  onDestinationDragEnd,
  activePinTarget = 'origin',
  style,
  showUserLocation,
  routeCoordinates,
  userLocation,
}: OmniMapViewProps) {
  const mapRef = useRef<MapView>(null);

  const fallbackHtml = useMemo(
    () =>
      HAS_GOOGLE_MAPS_KEY
        ? ''
        : buildLeafletMapHtml({
            origin,
            destination,
            onOriginDragEnd: Boolean(onOriginDragEnd),
            onDestinationDragEnd: Boolean(onDestinationDragEnd),
            activePinTarget,
            showUserLocation,
            routeCoordinates,
            userLocation,
          }),
    [
      activePinTarget,
      destination,
      onDestinationDragEnd,
      onOriginDragEnd,
      origin,
      routeCoordinates,
      showUserLocation,
      userLocation,
    ]
  );

  useEffect(() => {
    if (!HAS_GOOGLE_MAPS_KEY) return;
    const coordinatesToFit = routeCoordinates && routeCoordinates.length > 1
      ? routeCoordinates
      : [origin, destination].filter(Boolean) as MapLocation[];

    if (mapRef.current && coordinatesToFit.length > 1) {
      mapRef.current.fitToCoordinates(coordinatesToFit, {
        edgePadding: { top: 60, right: 60, bottom: 60, left: 60 },
        animated: true,
      });
      return;
    }

    if (mapRef.current && origin) {
      mapRef.current.animateToRegion({
        latitude: origin.latitude,
        longitude: origin.longitude,
        latitudeDelta: 0.01,
        longitudeDelta: 0.01,
      }, 500);
      return;
    }

    if (mapRef.current && userLocation && !origin && !destination) {
      mapRef.current.animateToRegion({
        latitude: userLocation.latitude,
        longitude: userLocation.longitude,
        latitudeDelta: 0.015,
        longitudeDelta: 0.015,
      }, 800);
    }
  }, [destination, origin, routeCoordinates, userLocation]);

  if (!HAS_GOOGLE_MAPS_KEY) {
    return (
      <View style={[styles.mapContainer, style]}>
        <WebView
          originWhitelist={['*']}
          source={{ html: fallbackHtml }}
          style={styles.nativeMap}
          javaScriptEnabled
          domStorageEnabled
          onMessage={(event) => {
            const parsed = parseMapMessagePayload(event.nativeEvent.data);
            if (!parsed) return;
            if (parsed.type === 'map_press') onMapPress?.(parsed.location);
            else if (parsed.type === 'origin_drag_end') onOriginDragEnd?.(parsed.location);
            else if (parsed.type === 'destination_drag_end') onDestinationDragEnd?.(parsed.location);
          }}
        />
      </View>
    );
  }

  return (
    <View style={[styles.mapContainer, style]}>
      <MapView
        ref={mapRef}
        style={styles.nativeMap}
        initialRegion={MERIDA_CENTER}
        showsUserLocation={showUserLocation}
        showsMyLocationButton={false}
        onPress={(event) => {
          if (!onMapPress) return;
          onMapPress({
            latitude: event.nativeEvent.coordinate.latitude,
            longitude: event.nativeEvent.coordinate.longitude,
          });
        }}
        customMapStyle={darkMapStyle}
      >
        {origin && (
          <Marker
            coordinate={{ latitude: origin.latitude, longitude: origin.longitude }}
            title={origin.name || 'Origen'}
            pinColor={activePinTarget === 'origin' ? COLORS.primary : COLORS.primaryDim}
            draggable={Boolean(onOriginDragEnd)}
            onDragEnd={(event) => {
              if (!onOriginDragEnd) return;
              onOriginDragEnd({
                latitude: event.nativeEvent.coordinate.latitude,
                longitude: event.nativeEvent.coordinate.longitude,
                name: origin.name,
              });
            }}
          />
        )}
        {destination && (
          <Marker
            coordinate={{ latitude: destination.latitude, longitude: destination.longitude }}
            title={destination.name || 'Destino'}
            pinColor={activePinTarget === 'destination' ? '#FF4444' : '#D56B6B'}
            draggable={Boolean(onDestinationDragEnd)}
            onDragEnd={(event) => {
              if (!onDestinationDragEnd) return;
              onDestinationDragEnd({
                latitude: event.nativeEvent.coordinate.latitude,
                longitude: event.nativeEvent.coordinate.longitude,
                name: destination.name,
              });
            }}
          />
        )}
        {routeCoordinates && routeCoordinates.length > 1 && (
          <Polyline
            coordinates={routeCoordinates}
            strokeColor={COLORS.primary}
            strokeWidth={4}
          />
        )}
      </MapView>
    </View>
  );
}

const styles = StyleSheet.create({
  mapContainer: {
    width: '100%',
    height: 220,
    borderRadius: BORDER_RADIUS.xl,
    overflow: 'hidden',
    backgroundColor: COLORS.surface,
  },
  nativeMap: {
    width: '100%',
    height: '100%',
  },
});
