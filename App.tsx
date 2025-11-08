/**
 * Sample React Native App
 * https://github.com/facebook/react-native
 *
 * @format
 */

import React, { useState, useEffect } from 'react';
import { StatusBar, useColorScheme, Modal } from 'react-native';
import {
  SafeAreaProvider,
} from 'react-native-safe-area-context';
import HealthMetricsComponent from './src/components/HealthMetrics';
import UploadTestResults from './src/components/UploadTestResults';
import { HEALTH_COLORS } from './src/constants/healthConstants';

function App() {
  console.log('🚀🚀🚀 LATEST CODE VERSION 2.0 - App started! 🚀🚀🚀');
  console.log('📱 Majestic Health App with real data, HRV permissions, and stress score UI');
  console.log('🔧 Features: No sample data, proper error handling, historical baselines');
  
  const isDarkMode = useColorScheme() === 'dark';
  const [showUploadModal, setShowUploadModal] = useState(false);

  useEffect(() => {
    console.log('[Theme] Apple Dark Mode tokens active:', {
      background: HEALTH_COLORS.background,
      surface: HEALTH_COLORS.cardBackground,
      border: HEALTH_COLORS.cardBorder,
      primary: HEALTH_COLORS.primary,
      textPrimary: HEALTH_COLORS.text.primary,
      textSecondary: HEALTH_COLORS.text.secondary,
      success: HEALTH_COLORS.success,
      warning: HEALTH_COLORS.warning,
      error: HEALTH_COLORS.error,
    });
  }, []);

  return (
    <SafeAreaProvider>
      <StatusBar barStyle={isDarkMode ? 'light-content' : 'dark-content'} />
      <HealthMetricsComponent onUploadPress={() => setShowUploadModal(true)} />
      
      <Modal
        visible={showUploadModal}
        animationType="slide"
        presentationStyle="pageSheet"
      >
        <UploadTestResults onClose={() => setShowUploadModal(false)} />
      </Modal>
    </SafeAreaProvider>
  );
}

export default App;
