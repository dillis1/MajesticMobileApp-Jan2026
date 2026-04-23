import React from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  FlatList,
  StyleSheet,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, Radii, Spacing } from '../../constants/designTokens';
import { ETHNICITY_OPTIONS } from '../../types/healthProfile';

interface Props {
  visible: boolean;
  selectedValue: string | null;
  onClose: () => void;
  onSelect: (value: string) => void;
}

export default function EthnicityPickerModal({
  visible,
  selectedValue,
  onClose,
  onSelect,
}: Props) {
  const insets = useSafeAreaInsets();

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={[styles.root, { paddingTop: insets.top + 10 }]}>
        <View style={styles.header}>
          <TouchableOpacity onPress={onClose} style={styles.iconBtn} activeOpacity={0.7}>
            <Text style={styles.backChevron}>‹</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Ethnicity</Text>
          <View style={styles.iconBtn} />
        </View>

        <FlatList
          data={ETHNICITY_OPTIONS}
          keyExtractor={item => item.value}
          renderItem={({ item }) => {
            const selected = item.value === selectedValue;
            return (
              <TouchableOpacity
                style={[styles.row, selected && styles.rowSelected]}
                activeOpacity={0.7}
                onPress={() => {
                  onSelect(item.value);
                  onClose();
                }}
              >
                <Text style={[styles.rowText, selected && styles.rowTextSelected]}>
                  {item.label}
                </Text>
                {selected && <Text style={styles.check}>✓</Text>}
              </TouchableOpacity>
            );
          }}
        />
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
});
