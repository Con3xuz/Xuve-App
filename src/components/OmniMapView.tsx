import React, { useEffect, useMemo } from 'react';
import { View, StyleSheet } from 'react-native';
import { COLORS, BORDER_RADIUS } from '../constants/theme';
import {
  buildLeafletMapHtml,
  parseMapMessagePayload,
  type MapLocation,
  type PinTarget,
} from './leafletMapHtml';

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
  useEffect(() => {
    const handler = (event: MessageEvent) => {
      const parsed = parseMapMessagePayload(event.data);
      if (!parsed) return;
      if (parsed.type === 'map_press') onMapPress?.(parsed.location);
      else if (parsed.type === 'origin_drag_end') onOriginDragEnd?.(parsed.location);
      else if (parsed.type === 'destination_drag_end') onDestinationDragEnd?.(parsed.location);
    };

    window.addEventListener('message', handler);
    return () => {
      window.removeEventListener('message', handler);
    };
  }, [onDestinationDragEnd, onMapPress, onOriginDragEnd]);

  const htmlContent = useMemo(
    () =>
      buildLeafletMapHtml({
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

  return (
    <View style={[styles.mapContainer, style]}>
      {/* @ts-ignore */}
      <iframe
        srcDoc={htmlContent}
        style={{
          width: '100%',
          height: '100%',
          border: 'none',
          borderRadius: 16,
        }}
      />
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
});
