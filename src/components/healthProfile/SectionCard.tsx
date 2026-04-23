import React, { ReactNode } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Colors, Radii } from '../../constants/designTokens';

interface Props {
  label: string;
  subtitle?: string;
  children: ReactNode;
  rightAccessory?: ReactNode;
}

export default function SectionCard({ label, subtitle, children, rightAccessory }: Props) {
  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <View style={{ flex: 1 }}>
          <Text style={styles.label}>{label}</Text>
          {subtitle && <Text style={styles.subtitle}>{subtitle}</Text>}
        </View>
        {rightAccessory}
      </View>
      <View style={styles.body}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 0.5,
    borderColor: Colors.BORDER_DEFAULT,
    borderRadius: Radii.TILE,
    padding: 14,
    backgroundColor: Colors.BG_CARD,
    marginBottom: 14,
  },
  head: { flexDirection: 'row', alignItems: 'center' },
  label: {
    color: Colors.TEXT_SECONDARY,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.2,
  },
  subtitle: {
    color: Colors.TEXT_TERTIARY,
    fontSize: 12,
    marginTop: 4,
  },
  body: { marginTop: 12, gap: 12 },
});
