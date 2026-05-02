import React from 'react';
import {
  View,
  Text,
  Modal,
  Pressable,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, Radii } from '../constants/designTokens';
import type { CompletionState } from '../hooks/useHealthHubCompletion';

interface Props {
  visible: boolean;
  onClose: () => void;
  completion: CompletionState;
  onGoToTopRisks: () => void;
  onGoToProfile: () => void;
  onGoToSymptoms: () => void;
}

export default function LockedOutputBottomSheet({
  visible,
  onClose,
  completion,
  onGoToTopRisks,
  onGoToProfile,
  onGoToSymptoms,
}: Props) {
  const insets = useSafeAreaInsets();

  function getCTA(): { label: string; onPress: () => void } {
    if (!completion.topRisksComplete) {
      return { label: 'Start Top Risks & Tests', onPress: onGoToTopRisks };
    }
    if (!completion.healthProfileComplete) {
      return { label: 'Complete Health Profile', onPress: onGoToProfile };
    }
    return { label: 'Add symptoms or confirm none', onPress: onGoToSymptoms };
  }

  const cta = getCTA();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <Pressable style={styles.overlay} onPress={onClose}>
        <Pressable
          style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}
          onPress={() => {}}
        >
          <View style={styles.handle} />
          <Text style={styles.title}>Complete setup to unlock this</Text>

          <View style={styles.checklist}>
            <CheckRow
              done={completion.topRisksComplete}
              label="Top Risks & Tests"
            />
            <CheckRow
              done={completion.healthProfileComplete}
              label="Health Profile"
            />
            <CheckRow
              done={completion.symptomsSignaled || completion.hasLab}
              label="Symptoms or Lab Result"
            />
          </View>

          <TouchableOpacity
            style={styles.ctaBtn}
            activeOpacity={0.85}
            onPress={() => { onClose(); cta.onPress(); }}
          >
            <Text style={styles.ctaBtnText}>{cta.label}</Text>
          </TouchableOpacity>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function CheckRow({ done, label }: { done: boolean; label: string }) {
  return (
    <View style={styles.checkRow}>
      <Text style={[styles.checkIcon, done && styles.checkIconDone]}>
        {done ? '✓' : '○'}
      </Text>
      <Text style={[styles.checkLabel, done && styles.checkLabelDone]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: Colors.BG_CARD,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: 0.5,
    borderColor: Colors.BORDER_DEFAULT,
    paddingHorizontal: 24,
    paddingTop: 12,
  },
  handle: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.BORDER_DEFAULT,
    marginBottom: 20,
  },
  title: {
    color: Colors.TEXT_WHITE,
    fontSize: 17,
    fontWeight: '700',
    marginBottom: 20,
  },
  checklist: { gap: 14, marginBottom: 28 },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  checkIcon: { fontSize: 16, color: Colors.TEXT_TERTIARY, width: 20, textAlign: 'center' },
  checkIconDone: { color: Colors.GREEN },
  checkLabel: { fontSize: 15, color: Colors.TEXT_SECONDARY },
  checkLabelDone: { color: Colors.TEXT_PRIMARY },
  ctaBtn: {
    backgroundColor: Colors.BLUE,
    borderRadius: Radii.CARD,
    paddingVertical: 15,
    alignItems: 'center',
  },
  ctaBtnText: { color: '#fff', fontSize: 16, fontWeight: '600' },
});
