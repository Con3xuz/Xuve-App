import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Keyboard,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import api from '../lib/api';
import { API_ROUTES } from '../lib/api-contract';
import type { GeoLocation } from '../features/rides';
import { SPACING, FONT_SIZE, BORDER_RADIUS, type XuveColors } from '../constants/theme';
import { useTheme } from '../context/ThemeContext';

type SuggestionSource = 'google' | 'preset' | 'device';

interface LocationSuggestion {
  id: string;
  placeId?: string;
  mainText: string;
  secondaryText: string;
  source: SuggestionSource;
  latitude?: number;
  longitude?: number;
}

interface UserCoords {
  latitude: number;
  longitude: number;
}

interface LocationSearchInputProps {
  placeholder?: string;
  value?: GeoLocation | null;
  onLocationSelect: (location: GeoLocation | null) => void;
  iconColor?: string;
  dotColor?: string;
  userLocation?: UserCoords | null;
  inlineDropdown?: boolean;
}

const COMMON_PLACES: LocationSuggestion[] = [
  { id: 'preset:c1', placeId: 'preset:c1', mainText: 'Plaza Bolívar de Trujillo', secondaryText: 'Centro, Trujillo', source: 'preset' },
  { id: 'preset:c2', placeId: 'preset:c2', mainText: 'Terminal de Pasajeros de Trujillo', secondaryText: 'La Plazuela, Trujillo', source: 'preset' },
  { id: 'preset:c3', placeId: 'preset:c3', mainText: 'Hospital José Gregorio Hernández', secondaryText: 'Av. Mendoza, Trujillo', source: 'preset' },
  { id: 'preset:c4', placeId: 'preset:c4', mainText: 'Monumento a la Virgen de la Paz', secondaryText: 'Peña de la Virgen, Trujillo', source: 'preset' },
  { id: 'preset:c5', placeId: 'preset:c5', mainText: 'Valera Centro', secondaryText: 'Av. Bolívar, Valera', source: 'preset' },
  { id: 'preset:c6', placeId: 'preset:c6', mainText: 'Terminal de Pasajeros de Valera', secondaryText: 'Las Acacias, Valera', source: 'preset' },
  { id: 'preset:c7', placeId: 'preset:c7', mainText: 'C.C. Plaza Valera', secondaryText: 'Valera, Trujillo', source: 'preset' },
  { id: 'preset:c8', placeId: 'preset:c8', mainText: 'Boconó Centro', secondaryText: 'Boconó, Trujillo', source: 'preset' },
];

const MY_LOCATION_ID = 'my_location';

function createSessionToken(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const rand = Math.random() * 16 | 0;
    const value = char === 'x' ? rand : (rand & 0x3) | 0x8;
    return value.toString(16);
  });
}

function mapRemoteSuggestion(item: any): LocationSuggestion {
  return {
    id: item.place_id,
    placeId: item.place_id,
    mainText: item.primary_text ?? item.full_text ?? 'Lugar',
    secondaryText: item.secondary_text ?? '',
    source: item.source === 'google' ? 'google' : 'preset',
  };
}

export default function LocationSearchInput({
  placeholder = 'Buscar ubicacion...',
  value,
  onLocationSelect,
  iconColor,
  dotColor,
  userLocation,
  inlineDropdown = false,
}: LocationSearchInputProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const resolvedIconColor = iconColor ?? colors.primary;
  const resolvedDotColor = dotColor ?? colors.primary;

  const [inputValue, setInputValue] = useState(value?.name || '');
  const [suggestions, setSuggestions] = useState<LocationSuggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [poweredByGoogle, setPoweredByGoogle] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sessionTokenRef = useRef(createSessionToken());

  useEffect(() => {
    setInputValue(value?.name || '');
  }, [value?.name]);

  useEffect(() => () => {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }
  }, []);

  const myLocationItem = useMemo<LocationSuggestion>(() => ({
    id: MY_LOCATION_ID,
    mainText: 'Mi ubicación actual',
    secondaryText: userLocation
      ? `${userLocation.latitude.toFixed(4)}, ${userLocation.longitude.toFixed(4)}`
      : 'GPS',
    source: 'device',
    latitude: userLocation?.latitude,
    longitude: userLocation?.longitude,
  }), [userLocation]);

  const buildShortSuggestions = useCallback((text: string): LocationSuggestion[] => {
    const normalized = text.trim().toLowerCase();
    const presets = normalized.length > 0
      ? COMMON_PLACES.filter((place) =>
          place.mainText.toLowerCase().includes(normalized)
          || place.secondaryText.toLowerCase().includes(normalized))
      : COMMON_PLACES.slice(0, 5);
    return userLocation ? [myLocationItem, ...presets].slice(0, 6) : presets.slice(0, 5);
  }, [myLocationItem, userLocation]);

  const fetchSuggestions = useCallback(async (text: string) => {
    try {
      const { data } = await api.post<{ suggestions?: any[] }>(API_ROUTES.geo.autocomplete, {
        input: text,
        latitude: userLocation?.latitude,
        longitude: userLocation?.longitude,
        session_token: sessionTokenRef.current,
      });
      const nextSuggestions = (data.suggestions ?? []).map(mapRemoteSuggestion);
      if (nextSuggestions.length > 0) {
        setSuggestions(nextSuggestions);
        setPoweredByGoogle(nextSuggestions.some((item) => item.source === 'google'));
      } else {
        setSuggestions(buildShortSuggestions(text));
        setPoweredByGoogle(false);
      }
    } catch {
      setSuggestions(buildShortSuggestions(text));
      setPoweredByGoogle(false);
    } finally {
      setLoading(false);
      setShowSuggestions(true);
    }
  }, [buildShortSuggestions, userLocation?.latitude, userLocation?.longitude]);

  const handleInputChange = useCallback((text: string) => {
    setInputValue(text);
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }

    if (text.trim().length < 2) {
      setSuggestions(buildShortSuggestions(text));
      setPoweredByGoogle(false);
      setShowSuggestions(true);
      setLoading(false);
      return;
    }

    setLoading(true);
    debounceRef.current = setTimeout(() => {
      void fetchSuggestions(text);
    }, 350);
  }, [buildShortSuggestions, fetchSuggestions]);

  const handleSelectSuggestion = useCallback(async (suggestion: LocationSuggestion) => {
    if (suggestion.id === MY_LOCATION_ID) {
      if (!userLocation) {
        return;
      }
      setInputValue('Mi ubicación actual');
      setShowSuggestions(false);
      setPoweredByGoogle(false);
      Keyboard.dismiss();
      onLocationSelect({
        latitude: userLocation.latitude,
        longitude: userLocation.longitude,
        name: 'Mi ubicación actual',
        address: 'Ubicación actual',
        source: 'device',
      });
      return;
    }

    if (!suggestion.placeId) {
      return;
    }

    setLoading(true);
    try {
      const { data } = await api.post<{ place: any }>(API_ROUTES.geo.placeDetails, {
        place_id: suggestion.placeId,
        session_token: sessionTokenRef.current,
      });
      const place = data.place;
      const selectedLocation: GeoLocation = {
        latitude: place.latitude,
        longitude: place.longitude,
        name: place.name ?? suggestion.mainText,
        address: place.address ?? suggestion.secondaryText,
        shortAddress: place.short_address ?? suggestion.secondaryText,
        placeId: place.place_id ?? suggestion.placeId,
        source: place.source ?? suggestion.source,
      };
      onLocationSelect(selectedLocation);
      setInputValue(selectedLocation.name);
    } catch {
      if (
        typeof suggestion.latitude === 'number'
        && typeof suggestion.longitude === 'number'
      ) {
        onLocationSelect({
          latitude: suggestion.latitude,
          longitude: suggestion.longitude,
          name: suggestion.mainText,
          address: suggestion.secondaryText,
          shortAddress: suggestion.secondaryText,
          placeId: suggestion.placeId,
          source: suggestion.source === 'device' ? 'device' : 'preset',
        });
        setInputValue(suggestion.mainText);
      }
    } finally {
      setLoading(false);
      setShowSuggestions(false);
      setPoweredByGoogle(false);
      sessionTokenRef.current = createSessionToken();
      Keyboard.dismiss();
    }
  }, [onLocationSelect, userLocation]);

  const handleClear = useCallback(() => {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }
    sessionTokenRef.current = createSessionToken();
    setInputValue('');
    setSuggestions([]);
    setLoading(false);
    setShowSuggestions(false);
    setPoweredByGoogle(false);
    onLocationSelect(null);
  }, [onLocationSelect]);

  return (
    <View style={styles.container}>
      <View style={styles.inputWrapper}>
        <View style={[styles.dot, { backgroundColor: resolvedDotColor }]} />
        <TextInput
          style={styles.input}
          value={inputValue}
          onChangeText={handleInputChange}
          onFocus={() => {
            sessionTokenRef.current = sessionTokenRef.current || createSessionToken();
            setSuggestions(buildShortSuggestions(inputValue));
            setPoweredByGoogle(false);
            setShowSuggestions(true);
          }}
          onBlur={() => {
            setTimeout(() => setShowSuggestions(false), 220);
          }}
          placeholder={placeholder}
          placeholderTextColor={colors.textLight}
          returnKeyType="search"
        />
        {loading && <ActivityIndicator size="small" color={colors.primary} style={styles.loader} />}
        {inputValue.length > 0 && !loading && (
          <TouchableOpacity onPress={handleClear} style={styles.clearBtn}>
            <Ionicons name="close-circle" size={18} color={colors.textLight} />
          </TouchableOpacity>
        )}
      </View>

      {showSuggestions && suggestions.length > 0 && (
        <View style={inlineDropdown ? styles.suggestionsInline : styles.suggestionsContainer}>
          {suggestions.map((item) => {
            const isMyLocation = item.id === MY_LOCATION_ID;
            const isPreset = item.source === 'preset' && !isMyLocation;
            return (
              <TouchableOpacity
                key={item.id}
                style={[styles.suggestionItem, isMyLocation && styles.myLocationItem]}
                onPress={() => {
                  void handleSelectSuggestion(item);
                }}
              >
                <Ionicons
                  name={isMyLocation ? 'navigate-circle' : 'location'}
                  size={isMyLocation ? 20 : 16}
                  color={isMyLocation ? colors.primary : resolvedIconColor}
                  style={styles.suggestionIcon}
                />
                <View style={styles.suggestionTextContainer}>
                  <Text
                    style={[styles.suggestionMainText, isMyLocation && styles.myLocationText]}
                    numberOfLines={1}
                  >
                    {item.mainText}
                  </Text>
                  {item.secondaryText ? (
                    <Text style={styles.suggestionSecondaryText} numberOfLines={1}>
                      {item.secondaryText}
                    </Text>
                  ) : null}
                </View>
                {isPreset && (
                  <View style={styles.popularBadge}>
                    <Text style={styles.popularBadgeText}>Popular</Text>
                  </View>
                )}
              </TouchableOpacity>
            );
          })}
          {poweredByGoogle && (
            <View style={styles.attributionContainer}>
              <Text style={styles.attributionText}>Powered by Google</Text>
            </View>
          )}
        </View>
      )}
    </View>
  );
}

function makeStyles(colors: XuveColors) {
  return StyleSheet.create({
    container: { position: 'relative', zIndex: 100 },
    inputWrapper: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surfaceHighlight,
      borderRadius: BORDER_RADIUS.lg,
      paddingHorizontal: SPACING.md,
      minHeight: 48,
    },
    dot: {
      width: 10,
      height: 10,
      borderRadius: 5,
      marginRight: SPACING.sm,
    },
    input: {
      flex: 1,
      fontSize: FONT_SIZE.md,
      color: colors.text,
      paddingVertical: SPACING.sm,
    },
    loader: { marginLeft: SPACING.sm },
    clearBtn: { marginLeft: SPACING.sm, padding: 4 },
    suggestionsContainer: {
      position: 'absolute',
      top: 52,
      left: 0,
      right: 0,
      backgroundColor: colors.surface,
      borderRadius: BORDER_RADIUS.lg,
      borderWidth: 1,
      borderColor: colors.border,
      maxHeight: 260,
      zIndex: 999,
      elevation: 10,
    },
    suggestionsInline: {
      marginTop: SPACING.xs,
      backgroundColor: colors.surface,
      borderRadius: BORDER_RADIUS.lg,
      borderWidth: 1,
      borderColor: colors.border,
    },
    suggestionItem: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      paddingVertical: SPACING.sm + 2,
      paddingHorizontal: SPACING.md,
      gap: SPACING.sm,
      borderBottomWidth: 1,
      borderBottomColor: colors.border + '40',
    },
    suggestionIcon: { marginTop: 2 },
    suggestionTextContainer: { flex: 1 },
    suggestionMainText: {
      fontSize: FONT_SIZE.sm,
      fontWeight: '500',
      color: colors.text,
    },
    suggestionSecondaryText: {
      fontSize: FONT_SIZE.xs,
      color: colors.textLight,
      marginTop: 1,
    },
    popularBadge: {
      backgroundColor: colors.primary + '20',
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: BORDER_RADIUS.full,
    },
    popularBadgeText: {
      fontSize: 10,
      fontWeight: '600',
      color: colors.primary,
    },
    myLocationItem: {
      backgroundColor: colors.primary + '10',
      borderBottomColor: colors.primary + '30',
    },
    myLocationText: {
      color: colors.primary,
      fontWeight: '600',
    },
    attributionContainer: {
      paddingHorizontal: SPACING.md,
      paddingVertical: SPACING.xs,
      alignItems: 'flex-end',
    },
    attributionText: {
      fontSize: 10,
      color: colors.textLight,
      fontWeight: '600',
    },
  });
}
