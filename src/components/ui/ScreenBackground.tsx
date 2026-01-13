// src/components/ui/ScreenBackground.tsx
// Reusable time-based background component

import React from 'react';
import { View, ImageBackground, StyleSheet } from 'react-native';
import { getBackgroundVariant, BACKGROUND_IMAGES } from '../../utils/getBackgroundVariant';

// Constants (declared once, exported for consumers)
export const IMAGE_HEIGHT = 550;
export const SPACER_HEIGHT_MAIN = 400;
export const SPACER_HEIGHT_DETAIL = 150;
export const HEADER_BG_COLOR = 'rgba(0,0,0,0.6)';

interface ScreenBackgroundProps {
  children: React.ReactNode;
}

export const ScreenBackground: React.FC<ScreenBackgroundProps> = ({ children }) => {
  const variant = getBackgroundVariant();
  
  return (
    <View style={styles.container}>
      {/* Absolute-positioned background */}
      <ImageBackground
        source={BACKGROUND_IMAGES[variant]}
        style={styles.backgroundImage}
        resizeMode="cover"
      />
      
      {/* Content (header + ScrollView passed as children) */}
      {children}
    </View>
  );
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
    right: 0,
    height: IMAGE_HEIGHT,
  },
});

export default ScreenBackground;
