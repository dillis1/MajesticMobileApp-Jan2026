import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  Alert,
  ScrollView,
  Image,
} from 'react-native';
import { launchImageLibrary, MediaType } from 'react-native-image-picker';
import { HEALTH_COLORS } from '../constants/healthConstants';

interface UploadTestResultsProps {
  onClose: () => void;
}

const UploadTestResults: React.FC<UploadTestResultsProps> = ({ onClose }) => {
  const [testType, setTestType] = useState('');
  const [testDate, setTestDate] = useState('');
  const [testResults, setTestResults] = useState('');
  const [notes, setNotes] = useState('');
  const [selectedFile, setSelectedFile] = useState<any>(null);

  const handleFilePicker = () => {
    const options = {
      mediaType: 'photo' as MediaType,
      includeBase64: false,
      maxHeight: 2000,
      maxWidth: 2000,
      quality: 0.8,
    };

    launchImageLibrary(options, (response) => {
      if (response.didCancel || response.errorMessage) {
        return;
      }

      if (response.assets && response.assets[0]) {
        setSelectedFile(response.assets[0]);
      }
    });
  };

  const handleUpload = () => {
    if (!testType || !testDate || !selectedFile) {
      Alert.alert('Missing Information', 'Please fill in all required fields and select a file.');
      return;
    }

    // Here you would typically upload the data to your backend
    Alert.alert(
      'Upload Successful',
      'Your test results have been uploaded successfully!',
      [
        {
          text: 'OK',
            onPress: () => {
              // Clear form
              setTestType('');
              setTestDate('');
              setTestResults('');
              setNotes('');
              setSelectedFile(null);
              // Close modal
              onClose();
            },
        },
      ]
    );
  };

  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={onClose}
        >
          <Text style={styles.backButtonText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Upload Test Results</Text>
      </View>

      <View style={styles.form}>
        <View style={styles.inputGroup}>
          <Text style={styles.label}>Test Type *</Text>
          <TextInput
            style={styles.input}
            value={testType}
            onChangeText={setTestType}
            placeholder="e.g., Blood Test, COVID-19, Cholesterol"
            placeholderTextColor={HEALTH_COLORS.text.muted}
          />
        </View>

        <View style={styles.inputGroup}>
          <Text style={styles.label}>Test Date *</Text>
          <TextInput
            style={styles.input}
            value={testDate}
            onChangeText={setTestDate}
            placeholder="YYYY-MM-DD"
            placeholderTextColor={HEALTH_COLORS.text.muted}
          />
        </View>

        <View style={styles.inputGroup}>
          <Text style={styles.label}>Test Results File *</Text>
          <TouchableOpacity style={styles.fileUploadButton} onPress={handleFilePicker}>
            <Text style={styles.fileUploadButtonText}>
              {selectedFile ? '📄 File Selected' : '📁 Choose File (PDF, JPG)'}
            </Text>
          </TouchableOpacity>
          {selectedFile && (
            <View style={styles.fileInfo}>
              <Text style={styles.fileName}>{selectedFile.fileName || 'Selected File'}</Text>
              <Text style={styles.fileSize}>
                {(selectedFile.fileSize / 1024 / 1024).toFixed(2)} MB
              </Text>
              {selectedFile.type?.startsWith('image/') && (
                <Image source={{ uri: selectedFile.uri }} style={styles.filePreview} />
              )}
            </View>
          )}
        </View>

        <View style={styles.inputGroup}>
          <Text style={styles.label}>Additional Notes</Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            value={notes}
            onChangeText={setNotes}
            placeholder="Any additional notes or comments..."
            placeholderTextColor={HEALTH_COLORS.text.muted}
            multiline
            numberOfLines={3}
            textAlignVertical="top"
          />
        </View>

        <TouchableOpacity style={styles.uploadButton} onPress={handleUpload}>
          <Text style={styles.uploadButtonText}>Upload Results</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: HEALTH_COLORS.background,
  },
  header: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: HEALTH_COLORS.cardBorder,
  },
  backButton: {
    marginBottom: 10,
  },
  backButtonText: {
    fontSize: 16,
    color: HEALTH_COLORS.primary,
    fontWeight: '500',
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 10,
  },
  form: {
    padding: 20,
  },
  inputGroup: {
    marginBottom: 20,
  },
  label: {
    fontSize: 16,
    fontWeight: '600',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 8,
  },
  input: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    borderWidth: 1,
    borderColor: HEALTH_COLORS.cardBorder,
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 16,
    color: HEALTH_COLORS.text.primary,
  },
  textArea: {
    height: 100,
  },
  uploadButton: {
    backgroundColor: HEALTH_COLORS.primary,
    borderRadius: 8,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 20,
  },
  uploadButtonText: {
    fontSize: 18,
    fontWeight: '600',
    color: HEALTH_COLORS.background,
  },
  fileUploadButton: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    borderWidth: 2,
    borderColor: HEALTH_COLORS.primary,
    borderStyle: 'dashed',
    borderRadius: 8,
    paddingVertical: 20,
    paddingHorizontal: 16,
    alignItems: 'center',
    marginBottom: 10,
  },
  fileUploadButtonText: {
    fontSize: 16,
    fontWeight: '500',
    color: HEALTH_COLORS.primary,
  },
  fileInfo: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    borderRadius: 8,
    padding: 12,
    borderWidth: 1,
    borderColor: HEALTH_COLORS.cardBorder,
  },
  fileName: {
    fontSize: 14,
    fontWeight: '600',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 4,
  },
  fileSize: {
    fontSize: 12,
    color: HEALTH_COLORS.text.muted,
    marginBottom: 8,
  },
  filePreview: {
    width: '100%',
    height: 150,
    borderRadius: 8,
    resizeMode: 'cover',
  },
});

export default UploadTestResults;
