import React, { useState } from 'react';
import { View, Text, TouchableOpacity, Alert, StyleSheet } from 'react-native';
import { Colors, Radii } from '../../constants/designTokens';
import SectionCard from './SectionCard';
import LabeledInput from './LabeledInput';
import RadioList from '../symptoms/RadioList';
import type { Medication } from '../../types/healthProfile';
import { DOSAGE_UNITS, FREQUENCY_OPTIONS } from '../../types/healthProfile';
import type { NewMedication } from '../../services/HealthProfileService';

interface Props {
  medications: Medication[];
  onAdd: (m: NewMedication) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
}

function formatDosage(m: Medication): string {
  const parts: string[] = [];
  if (m.dosageValue != null) {
    parts.push(`${m.dosageValue}${m.dosageUnit ? ` ${m.dosageUnit}` : ''}`);
  } else if (m.dosageUnit) {
    parts.push(m.dosageUnit);
  }
  if (m.frequency) parts.push(m.frequency);
  return parts.join(' · ');
}

export default function MedicationsSection({ medications, onAdd, onDelete }: Props) {
  const [name, setName] = useState('');
  const [dosage, setDosage] = useState('');
  const [unit, setUnit] = useState<string>('mg');
  const [frequency, setFrequency] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);

  const canSubmit = name.trim().length >= 2 && !busy;

  const handleAdd = async () => {
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      setError('Enter at least 2 characters');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const dv = dosage ? parseFloat(dosage) : null;
      await onAdd({
        medicationName: trimmed,
        dosageValue: dv != null && !isNaN(dv) ? dv : null,
        dosageUnit: dosage ? unit : null,
        frequency,
      });
      setName('');
      setDosage('');
      setUnit('mg');
      setFrequency(null);
      setShowForm(false);
    } catch (e: any) {
      setError(e?.message ?? 'Could not add');
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = (m: Medication) => {
    Alert.alert('Remove medication?', `Remove "${m.medicationName}" from your list?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          try {
            await onDelete(m.id);
          } catch (e: any) {
            Alert.alert('Could not remove', e?.message ?? 'Please try again.');
          }
        },
      },
    ]);
  };

  return (
    <SectionCard label="MEDICATIONS">
      {medications.length === 0 ? (
        <Text style={styles.empty}>No medications on file.</Text>
      ) : (
        <View style={{ gap: 8 }}>
          {medications.map((m, i) => {
            const meta = formatDosage(m);
            return (
              <View key={m.id ?? `${m.medicationName}-${i}`} style={styles.row}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.name} numberOfLines={1}>
                    {m.medicationName}
                  </Text>
                  {meta ? <Text style={styles.meta}>{meta}</Text> : null}
                </View>
                <TouchableOpacity
                  onPress={() => confirmDelete(m)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  activeOpacity={0.7}
                >
                  <Text style={styles.trash}>🗑</Text>
                </TouchableOpacity>
              </View>
            );
          })}
        </View>
      )}

      {!showForm ? (
        <TouchableOpacity
          style={styles.addBtn}
          onPress={() => setShowForm(true)}
          activeOpacity={0.8}
        >
          <Text style={styles.addBtnText}>+ Add medication</Text>
        </TouchableOpacity>
      ) : (
        <View style={{ gap: 10 }}>
          <LabeledInput
            label="Medication name"
            value={name}
            onChangeText={v => {
              setName(v);
              setError(null);
            }}
            placeholder="e.g., Metformin"
            autoCapitalize="sentences"
            maxLength={120}
          />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <LabeledInput
                label="Dosage"
                value={dosage}
                onChangeText={setDosage}
                keyboardType="decimal-pad"
                placeholder="500"
                maxLength={8}
              />
            </View>
          </View>
          <View style={{ gap: 6 }}>
            <Text style={styles.fieldLabel}>Unit</Text>
            <RadioList options={DOSAGE_UNITS} value={unit} onChange={setUnit} />
          </View>
          <View style={{ gap: 6 }}>
            <Text style={styles.fieldLabel}>Frequency</Text>
            <RadioList
              options={FREQUENCY_OPTIONS}
              value={frequency}
              onChange={setFrequency}
            />
          </View>
          {error && <Text style={styles.error}>{error}</Text>}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <TouchableOpacity
              style={[styles.saveBtn, !canSubmit && { opacity: 0.4 }]}
              disabled={!canSubmit}
              activeOpacity={0.8}
              onPress={handleAdd}
            >
              <Text style={styles.saveBtnText}>{busy ? 'Adding…' : 'Add'}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.cancelBtn}
              onPress={() => {
                setShowForm(false);
                setName('');
                setDosage('');
                setUnit('mg');
                setFrequency(null);
                setError(null);
              }}
              activeOpacity={0.7}
            >
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
    </SectionCard>
  );
}

const styles = StyleSheet.create({
  empty: { color: Colors.TEXT_TERTIARY, fontSize: 13 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderWidth: 0.5,
    borderColor: Colors.BORDER_SUBTLE,
    borderRadius: Radii.TILE,
    backgroundColor: Colors.BG_PRIMARY,
  },
  name: { color: Colors.TEXT_WHITE, fontSize: 14 },
  meta: { color: Colors.TEXT_SECONDARY, fontSize: 12, marginTop: 2 },
  trash: { fontSize: 16 },
  fieldLabel: { color: Colors.TEXT_SECONDARY, fontSize: 12, fontWeight: '600' },
  addBtn: {
    backgroundColor: '#0e1f3a',
    borderWidth: 0.5,
    borderColor: Colors.BORDER_BLUE,
    borderRadius: Radii.PILL,
    paddingHorizontal: 18,
    paddingVertical: 10,
    alignSelf: 'flex-start',
  },
  addBtnText: { color: Colors.BLUE, fontSize: 13, fontWeight: '600' },
  saveBtn: {
    backgroundColor: '#0e1f3a',
    borderWidth: 0.5,
    borderColor: Colors.BORDER_BLUE,
    borderRadius: Radii.PILL,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  saveBtnText: { color: Colors.BLUE, fontSize: 13, fontWeight: '600' },
  cancelBtn: { paddingHorizontal: 18, paddingVertical: 10 },
  cancelBtnText: { color: Colors.TEXT_SECONDARY, fontSize: 13 },
  error: { color: '#f87171', fontSize: 12 },
});
