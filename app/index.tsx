import React, { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useAuthStore } from '../src/stores/authStore';

const INTRO_VIDEO = require('../assets/videos/xuve-intro.mp4');
const FALLBACK_TIMEOUT_MS = 6000;

export default function SplashScreen() {
  const router = useRouter();
  const { isAuthenticated, isLoading, user } = useAuthStore();
  const [videoFinished, setVideoFinished] = useState(false);
  const hasNavigated = useRef(false);

  const player = useVideoPlayer(INTRO_VIDEO, (videoPlayer) => {
    videoPlayer.loop = false;
    videoPlayer.muted = Platform.OS === 'web';
    videoPlayer.play();
  });

  useEffect(() => {
    const endSub = player.addListener('playToEnd', () => {
      setVideoFinished(true);
    });

    const statusSub = player.addListener('statusChange', ({ status }) => {
      if (status === 'error') {
        setVideoFinished(true);
      }
    });

    const fallbackTimer = setTimeout(() => {
      setVideoFinished(true);
    }, FALLBACK_TIMEOUT_MS);

    return () => {
      endSub.remove();
      statusSub.remove();
      clearTimeout(fallbackTimer);
    };
  }, [player]);

  useEffect(() => {
    if (!videoFinished || isLoading || hasNavigated.current) return;

    hasNavigated.current = true;
    router.replace(isAuthenticated && user ? '/(main)/home' : '/(auth)/login');
  }, [videoFinished, isLoading, isAuthenticated, user, router]);

  return (
    <View style={styles.container}>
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
});
