import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Colors, Radii } from '../../constants/designTokens';
import type { UploadRow, UploadProcessingStatus } from '../../types/labs';

interface Props {
  uploads: UploadRow[];
  onRowPress: (upload: UploadRow) => void;
}

function formatDate(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

function statusChip(status: UploadProcessingStatus) {
  if (status === 'completed') return null;
  if (status === 'failed') {
    return { label: 'Failed — tap to retry', color: Colors.RED, bg: Colors.RED_BG };
  }
  // pending / processing
  return { label: 'Processing…', color: Colors.YELLOW, bg: Colors.YELLOW_BG };
}

export default function ContributingTestsCard({ uploads, onRowPress }: Props) {
  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.title}>CONTRIBUTING TESTS</Text>
      </View>

      {uploads.length === 0 ? (
        <Text style={styles.empty}>No uploads yet.</Text>
      ) : (
        uploads.map((u, idx) => {
          const chip = statusChip(u.processing_status);
          const title = u.lab_test_name?.trim() || u.filename;
          const sub = formatDate(u.test_date || u.created_at);
          return (
            <TouchableOpacity
              key={u.id}
              activeOpacity={0.75}
              onPress={() => onRowPress(u)}
              style={[styles.row, idx < uploads.length - 1 && styles.rowBorder]}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle} numberOfLines={1}>{title}</Text>
                {!!sub && <Text style={styles.rowSub}>{sub}</Text>}
              </View>
              {chip && (
                <View style={[styles.chip, { backgroundColor: chip.bg }]}>
                  <Text style={[styles.chipText, { color: chip.color }]}>{chip.label}</Text>
                </View>
              )}
              <Text style={styles.chevron}>›</Text>
            </TouchableOpacity>
          );
        })
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 0.5,
    borderColor: Colors.BORDER_DEFAULT,
    borderRadius: Radii.TILE,
    backgroundColor: Colors.BG_CARD,
    marginBottom: 14,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 10,
  },
  title: { color: Colors.TEXT_SECONDARY, fontSize: 11, fontWeight: '700', letterSpacing: 0.8 },
  historyLink: { color: Colors.BLUE, fontSize: 11, fontWeight: '600' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 10,
  },
  rowBorder: { borderBottomWidth: 0.5, borderBottomColor: Colors.BORDER_SUBTLE },
  rowTitle: { color: Colors.TEXT_WHITE, fontSize: 14, fontWeight: '500' },
  rowSub: { color: Colors.TEXT_SECONDARY, fontSize: 12, marginTop: 2 },
  chip: {
    borderRadius: Radii.PILL,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  chipText: { fontSize: 11, fontWeight: '600' },
  chevron: { color: Colors.TEXT_TERTIARY, fontSize: 20 },
  empty: {
    color: Colors.TEXT_SECONDARY,
    fontSize: 13,
    textAlign: 'center',
    paddingVertical: 30,
  },
});
