import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, Radii, Spacing } from '../../constants/designTokens';
import StepFooter from '../topRisks/StepFooter';
import StepSelection from './steps/StepSelection';
import StepCustomName from './steps/StepCustomName';
import StepLocation from './steps/StepLocation';
import StepPattern from './steps/StepPattern';
import StepModifiers from './steps/StepModifiers';
import StepFrequency from './steps/StepFrequency';
import StepDuration from './steps/StepDuration';
import StepNotes from './steps/StepNotes';
import {
  CUSTOM_SENTINEL,
  Duration,
  Frequency,
  OngoingSymptom,
  SavePayload,
} from '../../types/symptoms';
import { OTHER_LOCATION } from '../../content/symptomLocations';
import { OTHER_PATTERN, OTHER_MODIFIER, getModifiersForPattern } from '../../content/symptomPatterns';
import { getCategoryFromSymptom } from '../../content/symptomsList';
import { WIZARD_COPY } from '../../content/symptomWizardCopy';
import { getSymptom, saveSymptom } from '../../services/SymptomsService';

interface Props {
  editId?: number;
  onClose: () => void;
  onSaved: () => void;
  tabBarHeight: number;
}

type StepKey =
  | 'selection'
  | 'customName'
  | 'location'
  | 'pattern'
  | 'modifiers'
  | 'frequency'
  | 'duration'
  | 'notes';

interface FormState {
  symptom: string | null;
  symptomCustom: string;
  location: string | null;
  locationCustom: string;
  patterns: string[];
  patternCustom: string;
  modifiers: string[];
  modifierCustom: string;
  frequency: Frequency | null;
  duration: Duration | null;
  notes: string;
}

const EMPTY: FormState = {
  symptom: null,
  symptomCustom: '',
  location: null,
  locationCustom: '',
  patterns: [],
  patternCustom: '',
  modifiers: [],
  modifierCustom: '',
  frequency: null,
  duration: null,
  notes: '',
};

function computeStepOrder(f: FormState): StepKey[] {
  const order: StepKey[] = ['selection'];
  if (f.symptom === CUSTOM_SENTINEL) order.push('customName');
  order.push('location', 'pattern');
  const hasNonOther = f.patterns.some(p => p !== OTHER_PATTERN);
  if (hasNonOther) order.push('modifiers');
  order.push('frequency', 'duration', 'notes');
  return order;
}

export default function SymptomWizardScreen({ editId, onClose, onSaved, tabBarHeight }: Props) {
  const insets = useSafeAreaInsets();
  const [form, setForm] = useState<FormState>(EMPTY);
  const [loadingEdit, setLoadingEdit] = useState(!!editId);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    if (!editId) return;
    let cancelled = false;
    (async () => {
      try {
        const s = await getSymptom(editId);
        if (cancelled) return;
        setForm({
          symptom: s.isCustomSymptom ? CUSTOM_SENTINEL : s.symptom,
          symptomCustom: s.symptomCustom ?? (s.isCustomSymptom ? s.symptom : ''),
          location: s.location,
          locationCustom: s.locationCustom ?? '',
          patterns: s.patterns ?? [],
          patternCustom: s.patternCustom ?? '',
          modifiers: s.modifiers ?? [],
          modifierCustom: s.modifierCustom ?? '',
          frequency: s.frequency,
          duration: s.duration,
          notes: s.notes ?? '',
        });
        setLoadingEdit(false);
      } catch (e: any) {
        if (cancelled) return;
        setLoadError(e?.message ?? 'Could not load symptom');
        setLoadingEdit(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [editId]);

  const steps = useMemo(() => computeStepOrder(form), [form]);
  const currentKey = steps[stepIndex];
  const totalSteps = steps.length;

  const isDirty = useMemo(() => {
    return (
      !!form.symptom ||
      !!form.symptomCustom ||
      !!form.location ||
      !!form.locationCustom ||
      form.patterns.length > 0 ||
      !!form.patternCustom ||
      form.modifiers.length > 0 ||
      !!form.modifierCustom ||
      !!form.frequency ||
      !!form.duration ||
      !!form.notes
    );
  }, [form]);

  const update = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm(f => ({ ...f, [key]: value }));
    setSaveError(null);
  };

  const togglePattern = (p: string) => {
    setForm(f => {
      const next = f.patterns.includes(p) ? f.patterns.filter(x => x !== p) : [...f.patterns, p];
      // When a pattern is removed, drop its modifiers too.
      const removed = f.patterns.filter(x => !next.includes(x));
      const validMods = new Set<string>([OTHER_MODIFIER]);
      next.forEach(pn => getModifiersForPattern(pn).forEach(m => validMods.add(m)));
      const filteredMods = f.modifiers.filter(m => validMods.has(m));
      return { ...f, patterns: next, modifiers: filteredMods };
    });
    setSaveError(null);
  };

  const toggleModifier = (m: string) => {
    setForm(f => ({
      ...f,
      modifiers: f.modifiers.includes(m) ? f.modifiers.filter(x => x !== m) : [...f.modifiers, m],
    }));
    setSaveError(null);
  };

  const stepValid = useMemo(() => {
    switch (currentKey) {
      case 'selection':
        return !!form.symptom;
      case 'customName': {
        const t = form.symptomCustom.trim();
        return t.length >= 3 && t.length <= 100;
      }
      case 'location': {
        if (!form.location) return false;
        if (form.location === OTHER_LOCATION) {
          const t = form.locationCustom.trim();
          return t.length >= 2 && t.length <= 100;
        }
        return true;
      }
      case 'pattern': {
        if (form.patterns.length === 0) return false;
        if (form.patterns.includes(OTHER_PATTERN)) {
          const t = form.patternCustom.trim();
          if (t.length < 2 || t.length > 200) return false;
        }
        return true;
      }
      case 'modifiers': {
        if (form.modifiers.includes(OTHER_MODIFIER)) {
          const t = form.modifierCustom.trim();
          return t.length >= 2 && t.length <= 200;
        }
        return true;
      }
      case 'frequency':
        return !!form.frequency;
      case 'duration':
        return !!form.duration;
      case 'notes':
        return form.notes.length <= 500;
    }
  }, [currentKey, form]);

  const titleFor = (key: StepKey): string => {
    switch (key) {
      case 'selection': return WIZARD_COPY.selection.title;
      case 'customName': return WIZARD_COPY.customName.title;
      case 'location': return WIZARD_COPY.location.title;
      case 'pattern': return WIZARD_COPY.pattern.title;
      case 'modifiers': return WIZARD_COPY.modifiers.title;
      case 'frequency': return WIZARD_COPY.frequency.title;
      case 'duration': return WIZARD_COPY.duration.title;
      case 'notes': return WIZARD_COPY.notes.title;
    }
  };

  const subtitleFor = (key: StepKey): string | null => {
    switch (key) {
      case 'pattern': return WIZARD_COPY.pattern.subtitle;
      case 'modifiers': return WIZARD_COPY.modifiers.subtitle;
      default: return null;
    }
  };

  const tryClose = () => {
    if (!isDirty) { onClose(); return; }
    Alert.alert(
      editId ? 'Discard changes?' : 'Discard this symptom?',
      'Your entries will not be saved.',
      [
        { text: 'Keep editing', style: 'cancel' },
        { text: 'Discard', style: 'destructive', onPress: onClose },
      ],
    );
  };

  const handleBack = () => {
    if (stepIndex === 0) {
      tryClose();
      return;
    }
    setStepIndex(i => i - 1);
  };

  const handleNext = async () => {
    if (stepIndex < totalSteps - 1) {
      setStepIndex(i => i + 1);
      return;
    }
    await handleSave();
  };

  const buildPayload = (): SavePayload => {
    const isCustom = form.symptom === CUSTOM_SENTINEL;
    const finalSymptom = isCustom ? form.symptomCustom.trim() : (form.symptom ?? '');
    return {
      symptom: finalSymptom,
      symptomCustom: isCustom ? form.symptomCustom.trim() : null,
      isCustomSymptom: isCustom,
      symptomCategory: isCustom ? 'Custom' : getCategoryFromSymptom(finalSymptom),
      location: form.location ?? '',
      locationCustom: form.location === OTHER_LOCATION ? form.locationCustom.trim() : null,
      patterns: form.patterns,
      patternCustom: form.patterns.includes(OTHER_PATTERN) ? form.patternCustom.trim() : null,
      modifiers: form.modifiers,
      modifierCustom: form.modifiers.includes(OTHER_MODIFIER) ? form.modifierCustom.trim() : null,
      frequency: form.frequency!,
      duration: form.duration!,
      notes: form.notes.trim() ? form.notes.trim() : null,
      ...(editId ? { editId } : {}),
    };
  };

  const handleSave = async () => {
    setSaving(true);
    setSaveError(null);
    try {
      await saveSymptom(buildPayload());
      onSaved();
    } catch (e: any) {
      setSaveError(e?.message ?? 'Could not save symptom');
    } finally {
      setSaving(false);
    }
  };

  const renderStep = () => {
    switch (currentKey) {
      case 'selection':
        return <StepSelection value={form.symptom} onChange={v => update('symptom', v)} />;
      case 'customName':
        return <StepCustomName value={form.symptomCustom} onChange={v => update('symptomCustom', v)} />;
      case 'location':
        return (
          <StepLocation
            location={form.location}
            locationCustom={form.locationCustom}
            onChangeLocation={v => update('location', v)}
            onChangeCustom={v => update('locationCustom', v)}
          />
        );
      case 'pattern':
        return (
          <StepPattern
            patterns={form.patterns}
            patternCustom={form.patternCustom}
            onTogglePattern={togglePattern}
            onChangeCustom={v => update('patternCustom', v)}
          />
        );
      case 'modifiers':
        return (
          <StepModifiers
            patterns={form.patterns}
            modifiers={form.modifiers}
            modifierCustom={form.modifierCustom}
            onToggleModifier={toggleModifier}
            onChangeCustom={v => update('modifierCustom', v)}
          />
        );
      case 'frequency':
        return <StepFrequency value={form.frequency} onChange={v => update('frequency', v)} />;
      case 'duration':
        return <StepDuration value={form.duration} onChange={v => update('duration', v)} />;
      case 'notes':
        return <StepNotes value={form.notes} onChange={v => update('notes', v)} />;
    }
  };

  if (loadingEdit) {
    return (
      <View style={[styles.root, { backgroundColor: Colors.BG_PRIMARY, justifyContent: 'center' }]}>
        <ActivityIndicator color={Colors.BLUE} />
      </View>
    );
  }

  if (loadError) {
    return (
      <View style={[styles.root, { backgroundColor: Colors.BG_PRIMARY, paddingTop: insets.top + 20 }]}>
        <View style={{ padding: 20, gap: 12 }}>
          <Text style={styles.errorText}>{loadError}</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={onClose}>
            <Text style={styles.retryText}>Close</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  const isLast = stepIndex === totalSteps - 1;

  return (
    <KeyboardAvoidingView
      style={[styles.root, { backgroundColor: Colors.BG_PRIMARY }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
        <TouchableOpacity onPress={tryClose} style={styles.backBtn} activeOpacity={0.7}>
          <Text style={styles.backChevron}>‹</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{editId ? 'Edit symptom' : 'New symptom'}</Text>
        <View style={styles.stepPill}>
          <Text style={styles.stepPillText}>{stepIndex + 1} / {totalSteps}</Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: Spacing.H_MARGIN,
          paddingTop: 14,
          paddingBottom: tabBarHeight + 20,
        }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.stepTitle}>{titleFor(currentKey)}</Text>
        {subtitleFor(currentKey) && (
          <Text style={styles.stepSubtitle}>{subtitleFor(currentKey)}</Text>
        )}

        <View style={{ marginTop: 8 }}>{renderStep()}</View>

        {saveError && (
          <View style={styles.errorBanner}>
            <Text style={styles.errorBannerText}>{saveError}</Text>
          </View>
        )}

        <StepFooter
          onBack={handleBack}
          onNext={handleNext}
          nextLabel={isLast ? (saving ? 'Saving…' : WIZARD_COPY.notes.submitLabel) : 'Next →'}
          backLabel={stepIndex === 0 ? 'Cancel' : '← Back'}
          nextDisabled={!stepValid || saving}
        />
      </ScrollView>
    </KeyboardAvoidingView>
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
  backBtn: {
    width: 36, height: 36, alignItems: 'center', justifyContent: 'center', marginLeft: -8,
  },
  backChevron: { color: Colors.TEXT_WHITE, fontSize: 30, lineHeight: 32, fontWeight: '300' },
  headerTitle: {
    flex: 1, color: Colors.TEXT_WHITE, fontSize: 17, fontWeight: '600', textAlign: 'center',
  },
  stepPill: {
    paddingHorizontal: 10, paddingVertical: 4, borderRadius: Radii.PILL,
    backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: 0.5, borderColor: Colors.BORDER_DEFAULT,
    marginRight: -4,
  },
  stepPillText: { color: Colors.TEXT_SECONDARY, fontSize: 12, fontWeight: '600' },
  stepTitle: { color: Colors.TEXT_WHITE, fontSize: 20, fontWeight: '700', marginBottom: 6 },
  stepSubtitle: { color: Colors.TEXT_SECONDARY, fontSize: 13, lineHeight: 18, marginBottom: 4 },
  errorText: { color: '#f87171', fontSize: 14 },
  errorBanner: {
    marginTop: 14,
    backgroundColor: 'rgba(248,113,113,0.1)',
    borderWidth: 0.5,
    borderColor: 'rgba(248,113,113,0.3)',
    borderRadius: Radii.TILE,
    padding: 12,
  },
  errorBannerText: { color: '#f87171', fontSize: 13, lineHeight: 18 },
  retryBtn: {
    alignSelf: 'flex-start',
    backgroundColor: '#0e1f3a',
    borderWidth: 0.5,
    borderColor: Colors.BORDER_BLUE,
    borderRadius: Radii.PILL,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  retryText: { color: Colors.BLUE, fontSize: 13, fontWeight: '600' },
});
