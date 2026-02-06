/**
 * Onboarding Flow
 * Main onboarding container with swipeable screens and pagination
 * Includes permission flow as final gated step before completing onboarding
 */

import React, { useState, useRef, useCallback } from 'react';
import {
  View,
  Text,
  Image,
  ScrollView,
  StyleSheet,
  Dimensions,
  TouchableOpacity,
  NativeSyntheticEvent,
  NativeScrollEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ONBOARDING_SCREENS, SCREEN_OPACITIES } from './onboardingContent';
import OnboardingService from '../../services/OnboardingService';

// Permission flow screens (part of onboarding)
import PermissionExplanationScreen from '../PermissionExplanationScreen';
import PermissionBlockedScreen from '../PermissionBlockedScreen';
import DataHydrationScreen from '../DataHydrationScreen';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

// Background image
const nightBackground = require('../../assets/backgrounds/night.png');

// Onboarding phases - permission flow integrated as final step
type OnboardingPhase = 
  | 'swipeable_screens'   // Regular onboarding
  | 'permissions'         // Permission explanation + request
  | 'permissions_blocked' // Permissions denied (with retry)
  | 'data_hydration';     // Waiting for data

interface OnboardingFlowProps {
  onComplete: () => void;
}

const OnboardingFlow: React.FC<OnboardingFlowProps> = ({ onComplete }) => {
  const insets = useSafeAreaInsets();
  const scrollViewRef = useRef<ScrollView>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [phase, setPhase] = useState<OnboardingPhase>('swipeable_screens');
  
  console.log('🎬 OnboardingFlow RENDER - Current phase:', phase);

  // Handle scroll to update current index
  const handleScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const offsetX = event.nativeEvent.contentOffset.x;
    const index = Math.round(offsetX / SCREEN_WIDTH);
    setCurrentIndex(index);
  }, []);

  // Handle "Get Started" button press - Start permission flow (don't mark complete yet)
  const handleGetStarted = useCallback(() => {
    console.log('🚀 Get Started clicked - moving to permissions phase');
    setPhase('permissions');
  }, []);

  // Permission flow callbacks
  const handlePermissionsGranted = useCallback(() => {
    setPhase('data_hydration');
  }, []);

  const handlePermissionsDenied = useCallback(() => {
    setPhase('permissions_blocked');
  }, []);

  const handleRetryPermissions = useCallback(() => {
    setPhase('permissions');
  }, []);

  const handleDataReady = useCallback(async () => {
    // ONLY NOW mark onboarding as complete
    await OnboardingService.completeOnboarding();
    onComplete();
  }, [onComplete]);

  const handleDataTimeout = useCallback(async () => {
    // Complete onboarding even without data (scores will be locked)
    await OnboardingService.completeOnboarding();
    onComplete();
  }, [onComplete]);

  // Current background opacity (for swipeable screens)
  const backgroundOpacity = SCREEN_OPACITIES[currentIndex] || 1.0;

  // PHASE 1: Swipeable onboarding screens
  if (phase === 'swipeable_screens') {
    console.log('✅ Rendering swipeable screens');
    return (
      <View style={styles.container}>
        {/* Background image with changing opacity */}
        <Image
          source={nightBackground}
          style={[styles.backgroundImage, { opacity: backgroundOpacity }]}
          resizeMode="cover"
        />

        {/* Scrollable content */}
        <ScrollView
          ref={scrollViewRef}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onScroll={handleScroll}
          scrollEventThrottle={16}
          style={styles.scrollView}
        >
          {ONBOARDING_SCREENS.map((screen, index) => (
            <View key={index} style={[styles.screen, { paddingTop: insets.top + 60 }]}>
              <View style={styles.contentContainer}>
                <Text style={styles.headline}>{screen.headline}</Text>
                <Text style={styles.body}>{screen.body}</Text>

                {/* "Get Started" button on last screen */}
                {index === ONBOARDING_SCREENS.length - 1 && (
                  <TouchableOpacity
                    style={styles.getStartedButton}
                    onPress={handleGetStarted}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.getStartedText}>Get Started</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          ))}
        </ScrollView>

        {/* Pagination dots */}
        <View style={[styles.pagination, { bottom: insets.bottom + 40 }]}>
          {ONBOARDING_SCREENS.map((_, index) => (
            <View
              key={index}
              style={[
                styles.dot,
                index === currentIndex ? styles.dotActive : styles.dotInactive,
              ]}
            />
          ))}
        </View>
      </View>
    );
  }

  // PHASE 2: Permission explanation (with star background)
  if (phase === 'permissions') {
    console.log('📋 Rendering PermissionExplanationScreen');
    return (
      <View style={styles.container}>
        <Image source={nightBackground} style={styles.backgroundImage} resizeMode="cover" />
        <PermissionExplanationScreen 
          onPermissionsGranted={handlePermissionsGranted}
          onPermissionsDenied={handlePermissionsDenied}
        />
      </View>
    );
  }

  // PHASE 3: Permissions blocked (with star background)
  if (phase === 'permissions_blocked') {
    console.log('🚫 Rendering permissions blocked screen');
    return (
      <View style={styles.container}>
        <Image source={nightBackground} style={styles.backgroundImage} resizeMode="cover" />
        <PermissionBlockedScreen onRetry={handleRetryPermissions} />
      </View>
    );
  }

  // PHASE 4: Data hydration (with star background)
  if (phase === 'data_hydration') {
    console.log('⏳ Rendering data hydration screen');
    return (
      <View style={styles.container}>
        <Image source={nightBackground} style={styles.backgroundImage} resizeMode="cover" />
        <DataHydrationScreen
          onDataReady={handleDataReady}
          onTimeout={handleDataTimeout}
        />
      </View>
    );
  }

  return null; // Should never reach here
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
  },
  backgroundImage: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: SCREEN_WIDTH,
    height: SCREEN_HEIGHT,
  },
  scrollView: {
    flex: 1,
  },
  screen: {
    width: SCREEN_WIDTH,
    flex: 1,
    justifyContent: 'flex-start',
  },
  contentContainer: {
    flex: 1,
    paddingHorizontal: 32,
    justifyContent: 'center',
    paddingBottom: 120, // Space for pagination dots
  },
  headline: {
    fontSize: 32,
    fontWeight: '300',
    color: '#FFFFFF',
    marginBottom: 24,
    letterSpacing: 0.5,
  },
  body: {
    fontSize: 16,
    fontWeight: '400',
    color: 'rgba(255, 255, 255, 0.85)',
    lineHeight: 24,
    letterSpacing: 0.3,
  },
  getStartedButton: {
    backgroundColor: '#0A84FF',
    paddingVertical: 16,
    paddingHorizontal: 32,
    borderRadius: 12,
    alignSelf: 'center',
    marginTop: 40,
  },
  getStartedText: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '600',
  },
  pagination: {
    position: 'absolute',
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  dotActive: {
    backgroundColor: '#FFFFFF',
  },
  dotInactive: {
    backgroundColor: 'rgba(255, 255, 255, 0.4)',
  },
});

export default OnboardingFlow;
