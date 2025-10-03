/**
 * Sample React Native App
 * https://github.com/facebook/react-native
 *
 * @format
 */

import React, { useState } from 'react';
import { StatusBar, useColorScheme, Modal } from 'react-native';
import {
  SafeAreaProvider,
} from 'react-native-safe-area-context';
import HealthMetricsComponent from './src/components/HealthMetrics';
import UploadTestResults from './src/components/UploadTestResults';

function App() {
  console.log('🚀🚀🚀 LATEST CODE VERSION 2.0 - App started! 🚀🚀🚀');
  console.log('📱 Majestic Health App with real data, HRV permissions, and stress score UI');
  console.log('🔧 Features: No sample data, proper error handling, historical baselines');
  
  const isDarkMode = useColorScheme() === 'dark';
  const [showUploadModal, setShowUploadModal] = useState(false);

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
