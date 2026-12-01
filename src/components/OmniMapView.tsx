import React, { useEffect, useMemo } from 'react';
import { View, StyleSheet } from 'react-native';
import { COLORS, BORDER_RADIUS } from '../constants/theme';

const MERIDA_CENTER = {
  latitude: 8.5957,
  longitude: -71.1437,
};

const MAP_MESSAGE_SOURCE = 'omni-map';

type PinTarget = 'origin' | 'destination';

interface Location {
  latitude: number;
  longitude: number;
  name?: string;
}

interface OmniMapViewProps {
  origin?: Location | null;
  destination?: Location | null;
  onMapPress?: (location: Location) => void;
  onOriginDragEnd?: (location: Location) => void;
  onDestinationDragEnd?: (location: Location) => void;
  activePinTarget?: PinTarget;
  style?: any;
  showUserLocation?: boolean;
  routeCoordinates?: Location[];
  userLocation?: { latitude: number; longitude: number } | null;
}

function escapeForJsString(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/\n/g, ' ')
    .replace(/\r/g, ' ');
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
      const payload = event.data;
      if (!payload || payload.source !== MAP_MESSAGE_SOURCE) {
        return;
      }

      const location = {
        latitude: Number(payload.latitude),
        longitude: Number(payload.longitude),
      };
      if (!Number.isFinite(location.latitude) || !Number.isFinite(location.longitude)) {
        return;
      }

      if (payload.type === 'map_press') {
        onMapPress?.(location);
        return;
      }
      if (payload.type === 'origin_drag_end') {
        onOriginDragEnd?.(location);
        return;
      }
      if (payload.type === 'destination_drag_end') {
        onDestinationDragEnd?.(location);
      }
    };

    window.addEventListener('message', handler);
    return () => {
      window.removeEventListener('message', handler);
    };
  }, [onDestinationDragEnd, onMapPress, onOriginDragEnd]);

  const htmlContent = useMemo(() => {
    const centerLat = origin?.latitude || userLocation?.latitude || MERIDA_CENTER.latitude;
    const centerLng = origin?.longitude || userLocation?.longitude || MERIDA_CENTER.longitude;
    const zoom = origin && destination ? 13 : origin || destination ? 15 : 14;
    const routePoints = (routeCoordinates && routeCoordinates.length > 1)
      ? routeCoordinates.map((point) => [point.latitude, point.longitude])
      : origin && destination
        ? [[origin.latitude, origin.longitude], [destination.latitude, destination.longitude]]
        : [];

    const originTitle = escapeForJsString(origin?.name || 'Origen');
    const destinationTitle = escapeForJsString(destination?.name || 'Destino');
    const routePointsJson = JSON.stringify(routePoints);
    const userLocationJson = JSON.stringify(showUserLocation && userLocation ? userLocation : null);

    return `<!DOCTYPE html>
<html>
<head>
<meta name="viewport" content="width=device-width,initial-scale=1" />
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<style>
* { margin: 0; padding: 0; box-sizing: border-box; }
html, body, #map { width: 100%; height: 100%; background: #180F0D; }
.leaflet-control-zoom a { background: #1a1a1a !important; color: #EE921A !important; border-color: #333 !important; }
.leaflet-control-attribution { display: none !important; }
.leaflet-popup-content-wrapper, .leaflet-popup-tip { background: #221812; color: #FAF4EC; }
</style>
</head>
<body>
<div id="map"></div>
<script>
(function () {
  var map = L.map('map', { zoomControl: true, attributionControl: false }).setView([${centerLat}, ${centerLng}], ${zoom});
  var routePoints = ${routePointsJson};
  var userLocation = ${userLocationJson};

  function post(type, payload) {
    window.parent.postMessage(Object.assign({ source: '${MAP_MESSAGE_SOURCE}', type: type }, payload || {}), '*');
  }

  function createMarkerIcon(fillColor, isActive) {
    var size = isActive ? 22 : 18;
    return L.divIcon({
      className: '',
      html: '<div style="width:' + size + 'px;height:' + size + 'px;border-radius:50%;background:' + fillColor + ';border:3px solid #fff;box-shadow:0 0 0 2px rgba(24,15,13,0.45);"></div>',
      iconSize: [size, size],
      iconAnchor: [size / 2, size / 2],
    });
  }

  L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', { maxZoom: 19 }).addTo(map);

  if (userLocation) {
    L.circleMarker([userLocation.latitude, userLocation.longitude], {
      radius: 6,
      color: '#ffffff',
      weight: 2,
      fillColor: '#2EA2E5',
      fillOpacity: 1,
    }).addTo(map).bindPopup('Tu ubicación');
  }

  map.on('click', function (event) {
    post('map_press', {
      latitude: event.latlng.lat,
      longitude: event.latlng.lng,
    });
  });

  var fitPoints = [];
  if (routePoints.length > 1) {
    L.polyline(routePoints, { color: '#EE921A', weight: 4, opacity: 0.9 }).addTo(map);
    fitPoints = routePoints;
  }

  ${origin ? `
  var originMarker = L.marker([${origin.latitude}, ${origin.longitude}], {
    draggable: ${onOriginDragEnd ? 'true' : 'false'},
    icon: createMarkerIcon('${activePinTarget === 'origin' ? '#EE921A' : '#C35600'}', ${activePinTarget === 'origin' ? 'true' : 'false'})
  }).addTo(map).bindPopup('${originTitle}');
  originMarker.on('dragend', function (event) {
    var pos = event.target.getLatLng();
    post('origin_drag_end', { latitude: pos.lat, longitude: pos.lng });
  });
  fitPoints.push([${origin.latitude}, ${origin.longitude}]);
  ` : ''}

  ${destination ? `
  var destinationMarker = L.marker([${destination.latitude}, ${destination.longitude}], {
    draggable: ${onDestinationDragEnd ? 'true' : 'false'},
    icon: createMarkerIcon('${activePinTarget === 'destination' ? '#F36356' : '#D56B6B'}', ${activePinTarget === 'destination' ? 'true' : 'false'})
  }).addTo(map).bindPopup('${destinationTitle}');
  destinationMarker.on('dragend', function (event) {
    var pos = event.target.getLatLng();
    post('destination_drag_end', { latitude: pos.lat, longitude: pos.lng });
  });
  fitPoints.push([${destination.latitude}, ${destination.longitude}]);
  ` : ''}

  if (fitPoints.length > 1) {
    map.fitBounds(fitPoints, { padding: [30, 30] });
  }
})();
</script>
</body>
</html>`;
  }, [
    activePinTarget,
    destination,
    onDestinationDragEnd,
    onOriginDragEnd,
    origin,
    routeCoordinates,
    showUserLocation,
    userLocation,
  ]);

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
