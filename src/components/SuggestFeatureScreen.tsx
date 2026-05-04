import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Modal,
  Alert,
  ActivityIndicator,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, Radii, Spacing } from '../constants/designTokens';
import { submitSuggestion } from '../services/FeatureSuggestionService';

interface Props {
  visible: boolean;
  onClose: () => void;
}

export default function SuggestFeatureScreen({ visible, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit() {
    if (!message.trim() || submitting) return;
    setSubmitting(true);
    try {
      await submitSuggestion(message.trim());
      setMessage('');
      onClose();
      Alert.alert('Thanks!', 'Your suggestion was sent.');
    } catch (e: any) {
      Alert.alert('Could not send', e?.message ?? 'Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={[styles.root, { paddingTop: insets.top + 16 }]}>
          <TouchableOpacity style={styles.closeBtn} onPress={onClose} hitSlop={12}>
            <Text style={styles.closeBtnText}>✕</Text>
          </TouchableOpacity>

          <ScrollView
            contentContainerStyle={styles.scroll}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <Text style={styles.title}>Suggest a Feature</Text>
            <Text style={styles.privacy}>
              Do not include sensitive health information.
            </Text>

            <TextInput
              style={styles.input}
              placeholder="What would you like to see in Majestic?"
              placeholderTextColor={Colors.TEXT_TERTIARY}
              multiline
              maxLength={1000}
              value={message}
              onChangeText={setMessage}
              editable={!submitting}
              textAlignVertical="top"
            />

            <Text style={styles.charCount}>{message.length}/1000</Text>

            <TouchableOpacity
              style={[
                styles.submitBtn,
                (!message.trim() || submitting) && styles.submitBtnDisabled,
              ]}
              onPress={handleSubmit}
              disabled={!message.trim() || submitting}
              activeOpacity={0.8}
            >
              {submitting ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.submitBtnText}>Send</Text>
              )}
            </TouchableOpacity>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  root: {
    flex: 1,
    backgroundColor: Colors.BG_PRIMARY,
    paddingHorizontal: Spacing.H_MARGIN,
  },
  closeBtn: {
    position: 'absolute',
    top: 20,
    right: 20,
    zIndex: 10,
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtnText: { color: Colors.TEXT_SECONDARY, fontSize: 18 },
  scroll: { paddingTop: 24, paddingBottom: 40 },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: Colors.TEXT_WHITE,
    marginBottom: 8,
  },
  privacy: {
    fontSize: 13,
    color: Colors.TEXT_TERTIARY,
    marginBottom: 20,
  },
  input: {
    backgroundColor: Colors.BG_CARD,
    borderWidth: 0.5,
    borderColor: Colors.BORDER_DEFAULT,
    borderRadius: Radii.CARD,
    paddingHorizontal: 16,
    paddingVertical: 14,
    color: Colors.TEXT_PRIMARY,
    fontSize: 15,
    height: 160,
  },
  charCount: {
    fontSize: 12,
    color: Colors.TEXT_TERTIARY,
    textAlign: 'right',
    marginTop: 6,
    marginBottom: 20,
  },
  submitBtn: {
    backgroundColor: Colors.BLUE,
    borderRadius: Radii.CARD,
    paddingVertical: 15,
    alignItems: 'center',
  },
  submitBtnDisabled: { opacity: 0.4 },
  submitBtnText: { color: '#fff', fontSize: 16, fontWeight: '600' },
});
