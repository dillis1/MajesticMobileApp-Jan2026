import React, { ReactNode } from 'react';
import { View, Text, StyleSheet, ViewStyle } from 'react-native';
import { HEALTH_COLORS } from '../../constants/healthConstants';

interface ListSectionProps {
  title?: string;
  children: ReactNode;
  containerStyle?: ViewStyle;
}

export const ListSection: React.FC<ListSectionProps> = ({ title, children, containerStyle }) => {
  return (
    <View style={styles.sectionWrapper}>
      {title ? <Text style={styles.sectionTitle}>{title}</Text> : null}
      <View style={[styles.sectionContainer, containerStyle]}>
        {React.Children.map(children, (child) => {
          if (typeof child === 'string' || typeof child === 'number') {
            return <Text style={styles.itemLabel}>{String(child)}</Text>;
          }
          return child as React.ReactElement;
        })}
      </View>
    </View>
  );
};

interface ListItemProps {
  label: string;
  value?: string | number;
}

export const ListItem: React.FC<ListItemProps> = ({ label, value }) => {
  return (
    <View style={styles.itemContainer}>
      <Text style={styles.itemLabel}>{label}</Text>
      {value !== undefined ? (
        <Text style={styles.itemValue}>{String(value)}</Text>
      ) : null}
    </View>
  );
};

interface ListItemWithBarProps {
  label: string;
  value: string;
  barFillPercent: number; // 0-100
  barColor?: string;
}

export const ListItemWithBar: React.FC<ListItemWithBarProps> = ({
  label,
  value,
  barFillPercent,
  barColor = '#FFFFFF',
}) => {
  const clampedFill = Math.max(0, Math.min(100, barFillPercent));
  
  return (
    <View style={styles.itemWithBarContainer}>
      <View style={styles.itemRow}>
        <Text style={styles.itemLabel}>{label}</Text>
        <Text style={styles.itemValue}>{value}</Text>
      </View>
      <View style={styles.barBackground}>
        <View
          style={[
            styles.barFill,
            {
              width: `${clampedFill}%`,
              backgroundColor: barColor,
            },
          ]}
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  sectionWrapper: {
    paddingVertical: 8,
  },
  sectionTitle: {
    color: HEALTH_COLORS.text.secondary,
    fontSize: 14,
    marginBottom: 8,
    paddingHorizontal: 2,
  },
  sectionContainer: {
    backgroundColor: '#2C2C2E',
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: HEALTH_COLORS.cardBorder,
  },
  itemContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderTopWidth: 1,
    borderTopColor: HEALTH_COLORS.cardBorder,
  },
  itemLabel: {
    color: HEALTH_COLORS.text.primary,
    fontSize: 16,
    flex: 1,
    marginRight: 8,
  },
  itemValue: {
    color: HEALTH_COLORS.text.primary,
    fontSize: 16,
    fontWeight: '600',
  },
  itemWithBarContainer: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderTopWidth: 1,
    borderTopColor: HEALTH_COLORS.cardBorder,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  barBackground: {
    height: 4,
    backgroundColor: '#1A1A1C',
    borderRadius: 2,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 2,
  },
});


