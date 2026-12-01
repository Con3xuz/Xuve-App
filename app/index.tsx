import React, { useEffect, useMemo, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  Animated,
  Easing,
  Dimensions,
  Platform,
  Image,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useAuthStore } from '../src/stores/authStore';
import { SPACING, FONT_SIZE, XUVE_X, type XuveColors } from '../src/constants/theme';
import { useTheme } from '../src/context/ThemeContext';

const TAGLINE = 'SUPER APP VENEZOLANA';
const NAME_TAIL = 'uve';
const SCREEN_HEIGHT = Dimensions.get('window').height;
const USE_NATIVE_DRIVER = Platform.OS !== 'web';

export default function SplashScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { isAuthenticated, isLoading, user } = useAuthStore();

  const fallY = useRef(new Animated.Value(-SCREEN_HEIGHT)).current;
  const xScale = useRef(new Animated.Value(1)).current;
  const glowAnim = useRef(new Animated.Value(0.06)).current;
  const tailOpacities = useRef(NAME_TAIL.split('').map(() => new Animated.Value(0))).current;
  const taglineOpacities = useRef(TAGLINE.split('').map(() => new Animated.Value(0))).current;

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(glowAnim, { toValue: 0.20, duration: 2200, useNativeDriver: USE_NATIVE_DRIVER }),
        Animated.timing(glowAnim, { toValue: 0.06, duration: 2200, useNativeDriver: USE_NATIVE_DRIVER }),
      ])
    ).start();

    const dropAndBounce = Animated.sequence([
      Animated.timing(fallY, {
        toValue: 0,
        duration: 650,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
      Animated.parallel([
        Animated.sequence([
          Animated.timing(xScale, { toValue: 1.08, duration: 90, useNativeDriver: USE_NATIVE_DRIVER }),
          Animated.timing(xScale, { toValue: 1, duration: 90, useNativeDriver: USE_NATIVE_DRIVER }),
        ]),
        Animated.timing(fallY, {
          toValue: -70,
          duration: 180,
          easing: Easing.out(Easing.quad),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ]),
      Animated.timing(fallY, {
        toValue: 0,
        duration: 180,
        easing: Easing.in(Easing.quad),
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
      Animated.parallel([
        Animated.sequence([
          Animated.timing(xScale, { toValue: 1.04, duration: 70, useNativeDriver: USE_NATIVE_DRIVER }),
          Animated.timing(xScale, { toValue: 1, duration: 70, useNativeDriver: USE_NATIVE_DRIVER }),
        ]),
        Animated.timing(fallY, {
          toValue: -28,
          duration: 130,
          easing: Easing.out(Easing.quad),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ]),
      Animated.timing(fallY, {
        toValue: 0,
        duration: 130,
        easing: Easing.in(Easing.quad),
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
    ]);

    const tailReveal = Animated.stagger(
      90,
      tailOpacities.map((v) =>
        Animated.timing(v, { toValue: 1, duration: 220, useNativeDriver: USE_NATIVE_DRIVER })
      )
    );

    const taglineReveal = Animated.stagger(
      55,
      taglineOpacities.map((v) =>
        Animated.timing(v, { toValue: 1, duration: 180, useNativeDriver: USE_NATIVE_DRIVER })
      )
    );

    Animated.sequence([
      dropAndBounce,
      Animated.delay(120),
      tailReveal,
      Animated.delay(120),
      taglineReveal,
    ]).start();
  }, []);

  useEffect(() => {
    if (!isLoading) {
      const timer = setTimeout(() => {
        router.replace(isAuthenticated && user ? '/(main)/home' : '/(auth)/login');
      }, 3600);
      return () => clearTimeout(timer);
    }
  }, [isLoading, isAuthenticated, user, router]);

  return (
    <View style={styles.container}>
      <Animated.View style={[styles.glowCircle, { opacity: glowAnim }]} />

      <View style={styles.logoRow}>
        <Animated.View style={{ transform: [{ translateY: fallY }, { scale: xScale }] }}>
          <Image
            source={XUVE_X}
            style={styles.xImage}
            resizeMode="contain"
          />
        </Animated.View>
        <View style={styles.tailRow}>
          {NAME_TAIL.split('').map((ch, i) => (
            <Animated.Text key={`tail-${i}`} style={[styles.tailLetter, { opacity: tailOpacities[i] }]}>
              {ch}
            </Animated.Text>
          ))}
        </View>
      </View>

      <View style={styles.taglineRow}>
        {TAGLINE.split('').map((ch, i) => (
          <Animated.Text
            key={`tag-${i}`}
            style={[styles.taglineLetter, { opacity: taglineOpacities[i] }]}
          >
            {ch === ' ' ? '  ' : ch}
          </Animated.Text>
        ))}
      </View>

      <View style={styles.footer}>
        <ActivityIndicator size="small" color={colors.primary} />
        <Text style={styles.loadingText}>Cargando...</Text>
      </View>
    </View>
  );
}

function makeStyles(colors: XuveColors) {
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
      justifyContent: 'center',
      alignItems: 'center',
      padding: SPACING.xl,
    },
    glowCircle: {
      position: 'absolute',
      width: 320,
      height: 320,
      borderRadius: 160,
      backgroundColor: colors.primary,
    },
    logoRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
    },
    xImage: {
      width: 130,
      height: 130,
      marginRight: -6,
    },
    tailRow: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    tailLetter: {
      fontSize: 84,
      fontWeight: '300',
      color: colors.text,
      letterSpacing: -2,
      lineHeight: 92,
    },
    taglineRow: {
      flexDirection: 'row',
      marginTop: SPACING.md,
      flexWrap: 'wrap',
      justifyContent: 'center',
      maxWidth: 320,
    },
    taglineLetter: {
      fontSize: FONT_SIZE.md,
      color: colors.primary,
      letterSpacing: 3,
      fontWeight: '500',
    },
    footer: {
      position: 'absolute',
      bottom: SPACING.xxl * 2,
      alignItems: 'center',
      gap: SPACING.sm,
    },
    loadingText: {
      fontSize: FONT_SIZE.sm,
      color: colors.textSecondary,
      letterSpacing: 1,
    },
  });
}
