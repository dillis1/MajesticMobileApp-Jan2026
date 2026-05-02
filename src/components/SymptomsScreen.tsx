import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
  Alert,
  RefreshControl,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, Radii, Spacing } from '../constants/designTokens';
import { markSymptomsSignaled } from '../services/SymptomsCompletion';
import { useSymptoms } from '../hooks/useSymptoms';
import SymptomRow from './symptoms/SymptomRow';
import SymptomWizardScreen from './symptoms/SymptomWizardScreen';

interface Props {
  onBack: () => void;
  tabBarHeight: number;
}

type WizardMode =
  | { kind: 'closed' }
  | { kind: 'add' }
  | { kind: 'edit'; id: number };

export default function SymptomsScreen({ onBack, tabBarHeight }: Props) {
  const insets = useSafeAreaInsets();
  const { symptoms, loading, refreshing, error, refresh, remove, reload } = useSymptoms();
  const [wizard, setWizard] = useState<WizardMode>({ kind: 'closed' });

  const handleDelete = (id: number, name: string) => {
    Alert.alert(
      'Delete symptom?',
      `Remove "${name}" from your ongoing symptoms?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await remove(id);
            } catch (e: any) {
              Alert.alert('Could not delete', e?.message ?? 'Please try again.');
            }
          },
        },
      ],
    );
  };

  const RECENT_DURATIONS = ['less_than_2_weeks', '2_to_8_weeks', '2_to_6_months'];
  const LONG_TERM_DURATIONS = ['6_to_12_months', 'more_than_1_year', 'multiple_years'];

  const renderBody = () => {
    if (loading) {
      return (
        <View style={styles.centerState}>
          <ActivityIndicator color={Colors.BLUE} />
          <Text style={styles.stateText}>Loading your symptoms…</Text>
        </View>
      );
    }
    if (error) {
      return (
        <View style={styles.centerState}>
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={reload}>
            <Text style={styles.retryText}>Try again</Text>
          </TouchableOpacity>
        </View>
      );
    }
    if (symptoms.length === 0) {
      return (
        <View style={styles.centerState}>
          <Text style={styles.emptyTitle}>No symptoms logged yet</Text>
          <Text style={styles.emptySubtitle}>
            Track ongoing symptoms so we can spot patterns over time.
          </Text>
          <TouchableOpacity
            style={styles.primaryBtn}
            activeOpacity={0.8}
            onPress={() => setWizard({ kind: 'add' })}
          >
            <Text style={styles.primaryBtnText}>Add your first symptom</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.noSymptomsBtn}
            activeOpacity={0.7}
            onPress={() => { markSymptomsSignaled(); }}
          >
            <Text style={styles.noSymptomsBtnText}>I have no current symptoms</Text>
          </TouchableOpacity>
        </View>
      );
    }

    const recent = symptoms.filter(s => RECENT_DURATIONS.includes(s.duration));
    const longTerm = symptoms.filter(s => LONG_TERM_DURATIONS.includes(s.duration));

    return (
      <View>
        {recent.length > 0 && (
          <>
            <Text style={styles.groupHeading}>Recent</Text>
            {recent.map(s => (
              <SymptomRow
                key={s.id}
                symptom={s}
                onEdit={() => setWizard({ kind: 'edit', id: s.id })}
                onDelete={() => handleDelete(s.id, s.symptom)}
              />
            ))}
          </>
        )}
        {longTerm.length > 0 && (
          <>
            <Text style={[styles.groupHeading, recent.length > 0 && styles.groupHeadingSpaced]}>
              Long-Term
            </Text>
            {longTerm.map(s => (
              <SymptomRow
                key={s.id}
                symptom={s}
                onEdit={() => setWizard({ kind: 'edit', id: s.id })}
                onDelete={() => handleDelete(s.id, s.symptom)}
              />
            ))}
          </>
        )}
      </View>
    );
  };

  return (
    <View style={[styles.root, { backgroundColor: Colors.BG_PRIMARY }]}>
      <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
        <TouchableOpacity onPress={onBack} style={styles.headerSlot} activeOpacity={0.7}>
          <Text style={styles.backChevron}>‹</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Symptoms & Trends</Text>
        <View style={[styles.headerSlot, styles.headerSlotRight]}>
          <TouchableOpacity
            onPress={() => setWizard({ kind: 'add' })}
            style={styles.addBtn}
            activeOpacity={0.7}
          >
            <Text style={styles.addBtnText}>Add</Text>
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: Spacing.H_MARGIN,
          paddingTop: 14,
          paddingBottom: tabBarHeight + 20,
          flexGrow: 1,
        }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={Colors.BLUE} />
        }
        showsVerticalScrollIndicator={false}
      >
        {renderBody()}
      </ScrollView>

      {wizard.kind !== 'closed' && (
        <View style={StyleSheet.absoluteFill}>
          <SymptomWizardScreen
            editId={wizard.kind === 'edit' ? wizard.id : undefined}
            tabBarHeight={tabBarHeight}
            onClose={() => setWizard({ kind: 'closed' })}
            onSaved={() => {
              setWizard({ kind: 'closed' });
              markSymptomsSignaled();
              reload();
            }}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.H_MARGIN,
    paddingBottom: 10,
    borderBottomWidth: 0.5,
    borderBottomColor: Colors.BORDER_SUBTLE,
  },
  headerSlot: {
    width: 60, alignItems: 'flex-start', justifyContent: 'center',
  },
  headerSlotRight: { alignItems: 'flex-end' },
  backChevron: { color: Colors.TEXT_WHITE, fontSize: 30, lineHeight: 32, fontWeight: '300' },
  addBtn: {
    backgroundColor: Colors.BLUE,
    borderRadius: Radii.PILL,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  addBtnText: { color: '#fff', fontSize: 14, fontWeight: '600' },
  headerTitle: {
    flex: 1, color: Colors.TEXT_WHITE, fontSize: 17, fontWeight: '600', textAlign: 'center',
  },
  groupHeading: {
    color: Colors.TEXT_WHITE, fontSize: 18, fontWeight: '700', marginBottom: 10,
  },
  groupHeadingSpaced: { marginTop: 24 },
  centerState: {
    alignItems: 'center', justifyContent: 'center', paddingVertical: 60, gap: 14, paddingHorizontal: 20,
  },
  stateText: { color: Colors.TEXT_SECONDARY, fontSize: 14, textAlign: 'center' },
  errorText: { color: '#f87171', fontSize: 14, textAlign: 'center' },
  emptyTitle: { color: Colors.TEXT_WHITE, fontSize: 17, fontWeight: '600' },
  emptySubtitle: {
    color: Colors.TEXT_SECONDARY, fontSize: 13, textAlign: 'center', lineHeight: 19,
  },
  primaryBtn: {
    marginTop: 10,
    backgroundColor: '#0e1f3a',
    borderWidth: 0.5,
    borderColor: Colors.BORDER_BLUE,
    borderRadius: Radii.PILL,
    paddingHorizontal: 22,
    paddingVertical: 12,
  },
  primaryBtnText: { color: Colors.BLUE, fontSize: 14, fontWeight: '600' },
  retryBtn: {
    backgroundColor: '#0e1f3a',
    borderWidth: 0.5,
    borderColor: Colors.BORDER_BLUE,
    borderRadius: Radii.PILL,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  retryText: { color: Colors.BLUE, fontSize: 13, fontWeight: '600' },
  noSymptomsBtn: { paddingVertical: 8, paddingHorizontal: 16 },
  noSymptomsBtnText: { color: Colors.TEXT_SECONDARY, fontSize: 13 },
});
