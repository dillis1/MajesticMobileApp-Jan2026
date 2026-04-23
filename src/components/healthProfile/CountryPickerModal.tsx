import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, Radii, Spacing } from '../../constants/designTokens';
import { fetchCountries } from '../../services/HealthProfileService';
import type { Country } from '../../types/healthProfile';

interface Props {
  visible: boolean;
  selectedCode: string | null;
  onClose: () => void;
  onSelect: (country: Country) => void;
}

export default function CountryPickerModal({
  visible,
  selectedCode,
  onClose,
  onSelect,
}: Props) {
  const insets = useSafeAreaInsets();
  const [countries, setCountries] = useState<Country[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const ctrlRef = useRef<AbortController | null>(null);

  const load = async () => {
    ctrlRef.current?.abort();
    const ctrl = new AbortController();
    ctrlRef.current = ctrl;
    setLoading(true);
    setError(null);
    try {
      const data = await fetchCountries(ctrl.signal);
      if (ctrl.signal.aborted) return;
      setCountries(data);
    } catch (e: any) {
      if (ctrl.signal.aborted || e?.name === 'AbortError') return;
      setError(e?.message ?? 'Could not load countries');
    } finally {
      if (!ctrl.signal.aborted) setLoading(false);
    }
  };

  useEffect(() => {
    if (!visible) return;
    load();
    return () => ctrlRef.current?.abort();
  }, [visible]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return countries;
    return countries.filter(c => c.name.toLowerCase().includes(q));
  }, [countries, query]);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={[styles.root, { paddingTop: insets.top + 10 }]}>
        <View style={styles.header}>
          <TouchableOpacity onPress={onClose} style={styles.iconBtn} activeOpacity={0.7}>
            <Text style={styles.backChevron}>‹</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Country</Text>
          <View style={styles.iconBtn} />
        </View>

        <View style={styles.searchWrap}>
          <TextInput
            style={styles.search}
            value={query}
            onChangeText={setQuery}
            placeholder="Search countries"
            placeholderTextColor={Colors.TEXT_TERTIARY}
            autoCorrect={false}
            autoCapitalize="none"
          />
        </View>

        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator color={Colors.BLUE} />
          </View>
        ) : error ? (
          <View style={styles.center}>
            <Text style={styles.error}>{error}</Text>
            <TouchableOpacity style={styles.retryBtn} onPress={load} activeOpacity={0.8}>
              <Text style={styles.retryText}>Try again</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <FlatList
            data={filtered}
            keyExtractor={item => item.code}
            renderItem={({ item }) => {
              const selected = item.code === selectedCode;
              return (
                <TouchableOpacity
                  style={[styles.row, selected && styles.rowSelected]}
                  activeOpacity={0.7}
                  onPress={() => {
                    onSelect(item);
                    onClose();
                  }}
                >
                  <Text style={[styles.rowText, selected && styles.rowTextSelected]}>
                    {item.name}
                  </Text>
                  {selected && <Text style={styles.check}>✓</Text>}
                </TouchableOpacity>
              );
            }}
            ListEmptyComponent={
              <Text style={styles.empty}>No countries match "{query}"</Text>
            }
            keyboardShouldPersistTaps="handled"
          />
        )}
      </View>
    </Modal>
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
  iconBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  backChevron: { color: Colors.TEXT_WHITE, fontSize: 30, lineHeight: 32, fontWeight: '300' },
  headerTitle: {
    flex: 1,
    color: Colors.TEXT_WHITE,
    fontSize: 17,
    fontWeight: '600',
    textAlign: 'center',
  },
  searchWrap: { padding: Spacing.H_MARGIN },
  search: {
    borderWidth: 0.5,
    borderColor: Colors.BORDER_DEFAULT,
    backgroundColor: Colors.BG_CARD,
    borderRadius: Radii.TILE,
    color: Colors.TEXT_WHITE,
    fontSize: 15,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.H_MARGIN,
    paddingVertical: 14,
    borderBottomWidth: 0.5,
    borderBottomColor: Colors.BORDER_SUBTLE,
  },
  rowSelected: { backgroundColor: '#0e1f3a' },
  rowText: { color: Colors.TEXT_PRIMARY, fontSize: 15 },
  rowTextSelected: { color: Colors.TEXT_WHITE, fontWeight: '600' },
  check: { color: Colors.BLUE, fontSize: 16, fontWeight: '700' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14 },
  error: { color: '#f87171', fontSize: 14 },
  retryBtn: {
    backgroundColor: '#0e1f3a',
    borderWidth: 0.5,
    borderColor: Colors.BORDER_BLUE,
    borderRadius: Radii.PILL,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  retryText: { color: Colors.BLUE, fontSize: 13, fontWeight: '600' },
  empty: { color: Colors.TEXT_TERTIARY, textAlign: 'center', padding: 40 },
});
