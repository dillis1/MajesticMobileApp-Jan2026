import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, Radii, Spacing } from '../constants/designTokens';
import FilePickerButton from './labs/FilePickerButton';
import UploadProgressBar from './labs/UploadProgressBar';
import DateField from './healthProfile/DateField';
import type { PreparedFile } from '../services/labs/fileUpload';
import { uploadLab, HttpError } from '../services/LabResultsService';
import {
  LAB_PRIVACY_COPY,
  LAB_IMPORTANT_INFO_COPY,
  LAB_MEDICAL_DISCLAIMER_COPY,
} from '../content/labDisclaimers';

interface Props {
  onBack: () => void;
  onUploaded: (uploadId: number) => void;
  onAuthExpired?: () => void;
  tabBarHeight: number;
}

export default function LabUploadScreen({
  onBack,
  onUploaded,
  onAuthExpired,
  tabBarHeight,
}: Props) {
  const insets = useSafeAreaInsets();
  const [file, setFile] = useState<PreparedFile | null>(null);
  const [labTestName, setLabTestName] = useState('');
  const [testDate, setTestDate] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const canSubmit = !!file && !submitting;

  const handleBack = () => {
    if ((file || labTestName.trim() || testDate) && !submitting) {
      Alert.alert('Discard upload?', 'Your selected file will be cleared.', [
        { text: 'Keep editing', style: 'cancel' },
        { text: 'Discard', style: 'destructive', onPress: onBack },
      ]);
      return;
    }
    if (!submitting) onBack();
  };

  const submit = async () => {
    if (!file) return;
    setSubmitting(true);
    setError(null);
    setProgress(0);
    try {
      const res = await uploadLab({
        file,
        labTestName: labTestName.trim(),
        testDate: testDate ?? '',
        onProgress: (loaded, total) => {
          if (total > 0) setProgress(loaded / total);
        },
      });
      const first = res.uploads?.[0];
      if (!first) {
        throw new Error('Upload succeeded but no record was returned.');
      }
      onUploaded(first.id);
    } catch (e: any) {
      if (e instanceof HttpError && e.status === 401) {
        onAuthExpired?.();
        return;
      }
      setError(e?.message ?? 'Upload failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
        <TouchableOpacity onPress={handleBack} style={styles.backBtn} activeOpacity={0.7}>
          <Text style={styles.backChevron}>‹</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Upload Test</Text>
        <View style={styles.backBtn} />
      </View>

      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: Spacing.H_MARGIN,
          paddingTop: 14,
          paddingBottom: tabBarHeight + 120,
        }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <FilePickerButton value={file} onChange={setFile} disabled={submitting} />

        <View style={{ height: 14 }} />

        <Text style={styles.label}>Lab test name (optional)</Text>
        <TextInput
          style={styles.input}
          value={labTestName}
          onChangeText={setLabTestName}
          placeholder="e.g., Comprehensive Metabolic Panel"
          placeholderTextColor={Colors.TEXT_TERTIARY}
          editable={!submitting}
          maxLength={200}
        />

        <View style={{ height: 14 }} />

        <DateField
          label="Test date (optional)"
          value={testDate}
          onChange={setTestDate}
          placeholder="Select date"
          maximumDate={new Date()}
        />

        {submitting && (
          <View style={{ marginTop: 18 }}>
            <UploadProgressBar progress={progress} label="Uploading…" />
          </View>
        )}

        {!!error && (
          <View style={styles.errorCard}>
            <Text style={styles.errorText}>{error}</Text>
            <TouchableOpacity onPress={submit} activeOpacity={0.8}>
              <Text style={styles.errorRetry}>Try again</Text>
            </TouchableOpacity>
          </View>
        )}

        <View style={styles.disclaimer}>
          <Text style={styles.disclaimerTitle}>Privacy & security</Text>
          <Text style={styles.disclaimerBody}>{LAB_PRIVACY_COPY}</Text>
        </View>
        <View style={styles.disclaimer}>
          <Text style={styles.disclaimerTitle}>Important information</Text>
          <Text style={styles.disclaimerBody}>{LAB_IMPORTANT_INFO_COPY}</Text>
        </View>
        <View style={styles.disclaimer}>
          <Text style={styles.disclaimerTitle}>Medical disclaimer</Text>
          <Text style={styles.disclaimerBody}>{LAB_MEDICAL_DISCLAIMER_COPY}</Text>
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: tabBarHeight + Math.max(insets.bottom, 12) }]}>
        <TouchableOpacity
          style={[styles.submitBtn, !canSubmit && { opacity: 0.5 }]}
          onPress={submit}
          disabled={!canSubmit}
          activeOpacity={0.85}
        >
          {submitting ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.submitText}>Upload</Text>
          )}
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.BG_PRIMARY },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.H_MARGIN,
    paddingBottom: 10,
    borderBottomWidth: 0.5,
    borderBottomColor: Colors.BORDER_SUBTLE,
  },
  backBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  backChevron: {
    color: Colors.TEXT_WHITE,
    fontSize: 30,
    lineHeight: 32,
    fontWeight: '300',
  },
  headerTitle: {
    flex: 1,
    color: Colors.TEXT_WHITE,
    fontSize: 17,
    fontWeight: '600',
    textAlign: 'center',
  },
  label: { color: Colors.TEXT_SECONDARY, fontSize: 12, fontWeight: '600', marginBottom: 6 },
  input: {
    borderWidth: 0.5,
    borderColor: Colors.BORDER_DEFAULT,
    borderRadius: Radii.TILE,
    backgroundColor: Colors.BG_PRIMARY,
    color: Colors.TEXT_WHITE,
    fontSize: 15,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  disclaimer: {
    marginTop: 18,
    borderWidth: 0.5,
    borderColor: Colors.BORDER_SUBTLE,
    borderRadius: Radii.TILE,
    padding: 12,
    gap: 6,
  },
  disclaimerTitle: { color: Colors.TEXT_WHITE, fontSize: 13, fontWeight: '700' },
  disclaimerBody: { color: Colors.TEXT_SECONDARY, fontSize: 12, lineHeight: 17 },
  errorCard: {
    marginTop: 14,
    borderWidth: 0.5,
    borderColor: 'rgba(248,113,113,0.4)',
    backgroundColor: Colors.RED_BG,
    borderRadius: Radii.TILE,
    padding: 14,
    gap: 8,
  },
  errorText: { color: Colors.RED, fontSize: 13 },
  errorRetry: { color: Colors.BLUE, fontSize: 13, fontWeight: '700' },
  footer: {
    paddingHorizontal: Spacing.H_MARGIN,
    paddingTop: 10,
    borderTopWidth: 0.5,
    borderTopColor: Colors.BORDER_SUBTLE,
    backgroundColor: Colors.BG_PRIMARY,
  },
  submitBtn: {
    backgroundColor: Colors.BLUE,
    borderRadius: Radii.PILL,
    paddingVertical: 14,
    alignItems: 'center',
  },
  submitText: { color: '#fff', fontSize: 15, fontWeight: '700' },
});
