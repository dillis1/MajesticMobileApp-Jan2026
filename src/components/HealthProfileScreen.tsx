import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  BackHandler,
  StyleSheet,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, Radii, Spacing } from '../constants/designTokens';
import { useHealthProfile } from '../hooks/useHealthProfile';
import { fetchCountries } from '../services/HealthProfileService';
import userProfileService from '../services/UserProfileService';
import DemographicsSection from './healthProfile/DemographicsSection';
import ReproductiveSection from './healthProfile/ReproductiveSection';
import LifestyleSection from './healthProfile/LifestyleSection';
import FamilyHistorySection from './healthProfile/FamilyHistorySection';
import ConditionsSection from './healthProfile/ConditionsSection';
import MedicationsSection from './healthProfile/MedicationsSection';
import AllergiesSection from './healthProfile/AllergiesSection';
import PreferencesSection from './healthProfile/PreferencesSection';
import CountryPickerModal from './healthProfile/CountryPickerModal';
import type { Country } from '../types/healthProfile';

interface Props {
  onBack: () => void;
  onOpenSymptoms: () => void;
  tabBarHeight: number;
}

export default function HealthProfileScreen({ onBack, onOpenSymptoms, tabBarHeight }: Props) {
  const insets = useSafeAreaInsets();
  const {
    profile,
    loading,
    error,
    errorStatus,
    refresh,
    draft,
    dirty,
    patch,
    resetDraft,
    saving,
    saveError,
    save,
    addCondition,
    deleteCondition,
    addMedication,
    deleteMedication,
  } = useHealthProfile();

  const [countryPickerOpen, setCountryPickerOpen] = useState(false);
  const [countryName, setCountryName] = useState<string | null>(null);

  // Pre-populate sex from local profile if server profile has none
  useEffect(() => {
    if (loading || draft.sex != null) return;
    (async () => {
      try {
        const local = await userProfileService.getProfile();
        if (!local?.sex) return;
        const mapped = local.sex === 'male' ? 'Male' : local.sex === 'female' ? 'Female' : null;
        if (mapped) patch({ sex: mapped });
      } catch {}
    })();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading]);

  // Resolve country code → name (cached after first load)
  useEffect(() => {
    const code = draft.countryOfResidence;
    if (!code) {
      setCountryName(null);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const list = await fetchCountries();
        if (cancelled) return;
        const match = list.find(c => c.code === code);
        setCountryName(match ? match.name : code);
      } catch {
        if (!cancelled) setCountryName(code);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [draft.countryOfResidence]);

  const tryClose = () => {
    if (!dirty) {
      onBack();
      return;
    }
    Alert.alert(
      'Discard changes?',
      'Your unsaved edits will be lost.',
      [
        { text: 'Keep editing', style: 'cancel' },
        {
          text: 'Discard',
          style: 'destructive',
          onPress: () => {
            resetDraft();
            onBack();
          },
        },
      ],
    );
  };

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      tryClose();
      return true;
    });
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dirty]);

  const handleSave = async () => {
    const ok = await save();
    if (!ok) return;
    // Mirror demographics into the local AsyncStorage profile so the legacy
    // ProfileScreen + HealthKit-derived features stay in sync.
    try {
      const sex =
        draft.sex === 'Male' ? 'male' : draft.sex === 'Female' ? 'female' : null;
      await userProfileService.saveProfile({
        sex: sex ?? undefined,
        dateOfBirth: draft.dateOfBirth ?? undefined,
      });
    } catch {
      // Non-fatal; server is source of truth.
    }
  };

  const renderHeader = () => (
    <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
      <TouchableOpacity onPress={tryClose} style={styles.iconBtn} activeOpacity={0.7}>
        <Text style={styles.backChevron}>‹</Text>
      </TouchableOpacity>
      <Text style={styles.headerTitle} numberOfLines={1}>
        Health Profile
      </Text>
      <View style={styles.iconBtn} />
    </View>
  );

  if (loading && !profile) {
    return (
      <View style={[styles.root, { backgroundColor: Colors.BG_PRIMARY }]}>
        {renderHeader()}
        <View style={styles.center}>
          <ActivityIndicator color={Colors.BLUE} />
        </View>
      </View>
    );
  }

  if (error && !profile) {
    const is401 = errorStatus === 401;
    return (
      <View style={[styles.root, { backgroundColor: Colors.BG_PRIMARY }]}>
        {renderHeader()}
        <View style={styles.center}>
          <Text style={styles.errorText}>
            {is401 ? 'Please sign in again to view your profile.' : error}
          </Text>
          {!is401 && (
            <TouchableOpacity style={styles.retryBtn} onPress={refresh} activeOpacity={0.8}>
              <Text style={styles.retryText}>Try again</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    );
  }

  const showReproductive = draft.sex === 'Female';

  return (
    <View style={[styles.root, { backgroundColor: Colors.BG_PRIMARY }]}>
      {renderHeader()}

      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: Spacing.H_MARGIN,
          paddingTop: 14,
          paddingBottom: tabBarHeight + (dirty ? 90 : 20),
        }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <DemographicsSection draft={draft} patch={patch} />
        {showReproductive && <ReproductiveSection draft={draft} patch={patch} />}
        <LifestyleSection draft={draft} patch={patch} />
        <FamilyHistorySection draft={draft} patch={patch} />

        <ConditionsSection
          conditions={draft.chronicConditions}
          onAdd={addCondition}
          onDelete={deleteCondition}
        />
        <MedicationsSection
          medications={draft.medications}
          onAdd={addMedication}
          onDelete={deleteMedication}
        />
        <AllergiesSection draft={draft} patch={patch} />
        <PreferencesSection
          draft={draft}
          countryName={countryName}
          patch={patch}
          onOpenCountryPicker={() => setCountryPickerOpen(true)}
        />

        <TouchableOpacity
          style={styles.symptomsTile}
          activeOpacity={0.7}
          onPress={() => {
            if (dirty) {
              Alert.alert(
                'Unsaved changes',
                'Save or discard your changes before opening Symptoms.',
                [{ text: 'OK', style: 'default' }],
              );
              return;
            }
            onOpenSymptoms();
          }}
        >
          <View style={{ flex: 1 }}>
            <Text style={styles.symptomsTileTitle}>Ongoing Symptoms & Trends</Text>
            <Text style={styles.symptomsTileSubtitle}>Track long-term symptoms</Text>
          </View>
          <Text style={styles.chevron}>›</Text>
        </TouchableOpacity>
      </ScrollView>

      {dirty && (
        <View style={[styles.footer, { bottom: tabBarHeight, paddingBottom: 12 }]}>
          {saveError && <Text style={styles.saveError}>{saveError}</Text>}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <TouchableOpacity
              style={styles.discardBtn}
              onPress={resetDraft}
              activeOpacity={0.7}
              disabled={saving}
            >
              <Text style={styles.discardText}>Discard</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.saveBtn, saving && { opacity: 0.6 }]}
              onPress={handleSave}
              activeOpacity={0.8}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <Text style={styles.saveText}>Save changes</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      )}

      <CountryPickerModal
        visible={countryPickerOpen}
        selectedCode={draft.countryOfResidence}
        onClose={() => setCountryPickerOpen(false)}
        onSelect={(c: Country) => {
          patch({ countryOfResidence: c.code });
          setCountryName(c.name);
        }}
      />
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
  iconBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  backChevron: { color: Colors.TEXT_WHITE, fontSize: 30, lineHeight: 32, fontWeight: '300' },
  headerTitle: {
    flex: 1,
    color: Colors.TEXT_WHITE,
    fontSize: 17,
    fontWeight: '600',
    textAlign: 'center',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
    gap: 14,
    paddingHorizontal: 20,
  },
  errorText: { color: '#f87171', fontSize: 14, textAlign: 'center' },
  retryBtn: {
    backgroundColor: '#0e1f3a',
    borderWidth: 0.5,
    borderColor: Colors.BORDER_BLUE,
    borderRadius: Radii.PILL,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  retryText: { color: Colors.BLUE, fontSize: 13, fontWeight: '600' },
  symptomsTile: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 0.5,
    borderColor: Colors.BORDER_DEFAULT,
    borderRadius: Radii.TILE,
    padding: 16,
    backgroundColor: Colors.BG_CARD,
    marginBottom: 14,
  },
  symptomsTileTitle: { color: Colors.TEXT_WHITE, fontSize: 14, fontWeight: '600' },
  symptomsTileSubtitle: { color: Colors.TEXT_SECONDARY, fontSize: 12, marginTop: 2 },
  chevron: { color: Colors.TEXT_SECONDARY, fontSize: 22, fontWeight: '300' },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: Spacing.H_MARGIN,
    paddingTop: 12,
    backgroundColor: 'rgba(10,10,20,0.96)',
    borderTopWidth: 0.5,
    borderTopColor: Colors.BORDER_SUBTLE,
  },
  saveError: { color: '#f87171', fontSize: 12, marginBottom: 8 },
  discardBtn: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: Radii.PILL,
    borderWidth: 0.5,
    borderColor: Colors.BORDER_DEFAULT,
  },
  discardText: { color: Colors.TEXT_SECONDARY, fontSize: 14, fontWeight: '600' },
  saveBtn: {
    flex: 1,
    backgroundColor: Colors.BLUE,
    borderRadius: Radii.PILL,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveText: { color: '#fff', fontSize: 14, fontWeight: '700' },
});
