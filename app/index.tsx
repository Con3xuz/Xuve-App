import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Platform, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuthStore } from '../src/stores/authStore';
import { XUVE_X } from '../src/constants/theme';

const INTRO_VIDEO = require('../assets/videos/xuve-intro.mp4');
const FALLBACK_TIMEOUT_MS = 6000;
const NO_VIDEO_DELAY_MS = 1500;

type ExpoVideoModule = typeof import('expo-video');

let expoVideoModule: ExpoVideoModule | null = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const mod = require('expo-video') as ExpoVideoModule;
  if (mod && typeof mod.useVideoPlayer === 'function' && mod.VideoView) {
    expoVideoModule = mod;
  }
} catch {
  // Native module ExpoVideo is not compiled into this binary yet (e.g. older Dev Build)
  expoVideoModule = null;
}

function VideoIntro({
  expoVideo,
  onFinish,
}: {
  expoVideo: ExpoVideoModule;
  onFinish: () => void;
}) {
  const { useVideoPlayer, VideoView } = expoVideo;

  const player = useVideoPlayer(INTRO_VIDEO, (videoPlayer) => {
    videoPlayer.loop = false;
    videoPlayer.muted = Platform.OS === 'web';
    videoPlayer.play();
  });

  useEffect(() => {
    const endSub = player.addListener('playToEnd', onFinish);
    const statusSub = player.addListener('statusChange', ({ status }) => {
      if (status === 'error') {
        onFinish();
      }
    });

    const fallbackTimer = setTimeout(onFinish, FALLBACK_TIMEOUT_MS);

    return () => {
      endSub.remove();
      statusSub.remove();
      clearTimeout(fallbackTimer);
    };
  }, [player, onFinish]);

  return (
    <VideoView
      player={player}
      style={styles.video}
      contentFit="contain"
      nativeControls={false}
      allowsFullscreen={false}
      allowsPictureInPicture={false}
      playsInline
      useExoShutter={false}
    />
  );
}

function FallbackIntro({ onFinish }: { onFinish: () => void }) {
  useEffect(() => {
    const timer = setTimeout(onFinish, NO_VIDEO_DELAY_MS);
    return () => clearTimeout(timer);
  }, [onFinish]);

  return (
    <View style={styles.fallbackContainer}>
      <Image source={XUVE_X} style={styles.logo} resizeMode="contain" />
      <ActivityIndicator size="small" color="#F97316" style={styles.spinner} />
    </View>
  );
}

export default function SplashScreen() {
  const router = useRouter();
  const { isAuthenticated, isLoading, user } = useAuthStore();
  const [introFinished, setIntroFinished] = useState(false);
  const hasNavigated = useRef(false);

  const handleFinish = useRef(() => {
    setIntroFinished(true);
  }).current;

  useEffect(() => {
    if (!introFinished || isLoading || hasNavigated.current) return;

    hasNavigated.current = true;
    router.replace(isAuthenticated && user ? '/(main)/home' : '/(auth)/login');
  }, [introFinished, isLoading, isAuthenticated, user, router]);

  return (
    <View style={styles.container}>
      {expoVideoModule ? (
        <VideoIntro expoVideo={expoVideoModule} onFinish={handleFinish} />
      ) : (
        <FallbackIntro onFinish={handleFinish} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
    justifyContent: 'center',
    alignItems: 'center',
  },
  video: {
    width: '100%',
    height: '100%',
  },
  fallbackContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  logo: {
    width: 140,
    height: 140,
  },
  spinner: {
    marginTop: 24,
  },
});
