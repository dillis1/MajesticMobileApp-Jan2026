import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Colors, Radii } from '../../constants/designTokens';

interface Props {
  count: number;
  onPress: () => void;
}

export default function PendingReviewBanner({ count, onPress }: Props) {
  if (count <= 0) return null;
  return (
    <TouchableOpacity style={styles.banner} activeOpacity={0.8} onPress={onPress}>
      <View style={{ flex: 1 }}>
        <Text style={styles.title}>
          {count} {count === 1 ? 'metric needs' : 'metrics need'} review
        </Text>
        <Text style={styles.sub}>AI flagged items that need your approval.</Text>
      </View>
      <Text style={styles.cta}>Review</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 0.5,
    borderColor: 'rgba(251,191,36,0.4)',
    borderRadius: Radii.TILE,
    backgroundColor: Colors.YELLOW_BG,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 14,
  },
  title: { color: Colors.TEXT_WHITE, fontSize: 14, fontWeight: '700' },
  sub: { color: Colors.TEXT_SECONDARY, fontSize: 12, marginTop: 2 },
  cta: { color: Colors.YELLOW, fontSize: 13, fontWeight: '700' },
});
