import React, { useState } from 'react';
import { View, Text, TouchableOpacity, Alert, StyleSheet } from 'react-native';
import { Colors, Radii } from '../../constants/designTokens';
import SectionCard from './SectionCard';
import LabeledInput from './LabeledInput';
import ConditionStatusPill from './ConditionStatusPill';
import type { ChronicCondition } from '../../types/healthProfile';

interface Props {
  conditions: ChronicCondition[];
  onAdd: (name: string) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
}

export default function ConditionsSection({ conditions, onAdd, onDelete }: Props) {
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleAdd = async () => {
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      setError('Enter at least 2 characters');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onAdd(trimmed);
      setName('');
    } catch (e: any) {
      setError(e?.message ?? 'Could not add');
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = (c: ChronicCondition) => {
    Alert.alert('Remove condition?', `Remove "${c.conditionName}" from your list?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          try {
            await onDelete(c.id);
          } catch (e: any) {
            Alert.alert('Could not remove', e?.message ?? 'Please try again.');
          }
        },
      },
    ]);
  };

  return (
    <SectionCard label="CHRONIC CONDITIONS">
      {conditions.length === 0 ? (
        <Text style={styles.empty}>No conditions on file.</Text>
      ) : (
        <View style={{ gap: 8 }}>
          {conditions.map((c, i) => (
            <View key={c.id ?? `${c.conditionName}-${i}`} style={styles.row}>
              <Text style={styles.name} numberOfLines={2}>
                {c.conditionName}
              </Text>
              <ConditionStatusPill status={c.status} />
              <TouchableOpacity
                onPress={() => confirmDelete(c)}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                activeOpacity={0.7}
              >
                <Text style={styles.trash}>🗑</Text>
              </TouchableOpacity>
            </View>
          ))}
        </View>
      )}

      <View style={{ gap: 8, marginTop: 4 }}>
        <LabeledInput
          label="Add a condition"
          value={name}
          onChangeText={v => {
            setName(v);
            setError(null);
          }}
          placeholder="e.g., Hypertension"
          autoCapitalize="sentences"
          maxLength={80}
        />
        {error && <Text style={styles.error}>{error}</Text>}
        <TouchableOpacity
          style={[styles.addBtn, (busy || name.trim().length < 2) && { opacity: 0.4 }]}
          disabled={busy || name.trim().length < 2}
          activeOpacity={0.8}
          onPress={handleAdd}
        >
          <Text style={styles.addBtnText}>{busy ? 'Adding…' : 'Add condition'}</Text>
        </TouchableOpacity>
      </View>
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
  name: { color: Colors.TEXT_WHITE, fontSize: 14, flex: 1 },
  trash: { fontSize: 16 },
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
  error: { color: '#f87171', fontSize: 12 },
});
