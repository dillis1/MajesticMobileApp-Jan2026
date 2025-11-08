import React, { ReactNode } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { HEALTH_COLORS } from '../../constants/healthConstants';

interface ListSectionProps {
  title?: string;
  children: ReactNode;
}

export const ListSection: React.FC<ListSectionProps> = ({ title, children }) => {
  return (
    <View style={styles.sectionWrapper}>
      {title ? <Text style={styles.sectionTitle}>{title}</Text> : null}
      <View style={styles.sectionContainer}>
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

const styles = StyleSheet.create({
  sectionWrapper: {
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  sectionTitle: {
    color: HEALTH_COLORS.text.secondary,
    fontSize: 14,
    marginBottom: 8,
    paddingHorizontal: 2,
  },
  sectionContainer: {
    backgroundColor: HEALTH_COLORS.cardBackground,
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
});


