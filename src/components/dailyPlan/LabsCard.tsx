import React, { useState } from 'react';
import { View, Text, TouchableOpacity, Linking, StyleSheet } from 'react-native';
import { Colors, Radii, Typography } from '../../constants/designTokens';
import type { LabsAction } from '../../types/dailyPlan';
import WhyPanel from './WhyPanel';

interface Props {
  labs: LabsAction;
}

const QUEST_URL = 'https://appointment.questdiagnostics.com/find-location/as-location-finder';

export default function LabsCard({ labs }: Props) {
  const [dismissed, setDismissed] = useState(false);
  if (dismissed) return null;

  const hasMetric = !!(labs.metric_label || labs.metric_value);

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <Text style={styles.headerLabel}>LAB TEST</Text>
        <TouchableOpacity onPress={() => setDismissed(true)} activeOpacity={0.6}>
          <Text style={styles.dismiss}>✕</Text>
        </TouchableOpacity>
      </View>

      <Text style={styles.actionText}>{labs.action_text}</Text>
      {labs.sub_text ? <Text style={styles.subText}>{labs.sub_text}</Text> : null}

      {hasMetric && (
        <View style={styles.metricBox}>
          {labs.metric_label ? (
            <Text style={styles.metricLabel}>{labs.metric_label}</Text>
          ) : null}
          <View style={styles.metricValueRow}>
            {labs.metric_value ? (
              <Text style={styles.metricValue}>{labs.metric_value}</Text>
            ) : null}
            {labs.metric_unit ? (
              <Text style={styles.metricUnit}>{labs.metric_unit}</Text>
            ) : null}
          </View>
          {labs.metric_context ? (
            <Text style={styles.metricContext}>{labs.metric_context}</Text>
          ) : null}
        </View>
      )}

      {labs.health_driver ? (
        <Text style={styles.driver}>{labs.health_driver}</Text>
      ) : null}
      {labs.short_why ? <Text style={styles.shortWhy}>{labs.short_why}</Text> : null}

      <TouchableOpacity
        style={styles.questBtn}
        activeOpacity={0.8}
        onPress={() => Linking.openURL(QUEST_URL).catch(() => {})}
      >
        <Text style={styles.questBtnText}>Find a Quest near you ↗</Text>
      </TouchableOpacity>

      <WhyPanel
        why_intro={labs.why_intro}
        why_bullet_state={labs.why_bullet_state}
        why_bullet_why={labs.why_bullet_why}
        why_bullet_impact={labs.why_bullet_impact}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.BG_CARD,
    borderWidth: 0.5,
    borderColor: Colors.BORDER_DEFAULT,
    borderRadius: Radii.TILE,
    padding: 16,
    marginBottom: 12,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  headerLabel: {
    color: Colors.TEXT_TERTIARY,
    fontSize: Typography.FONT_SMALL,
    fontWeight: '600',
    letterSpacing: 0.5,
  },
  dismiss: {
    color: Colors.TEXT_SECONDARY,
    fontSize: 14,
    paddingHorizontal: 6,
  },
  actionText: {
    color: Colors.TEXT_WHITE,
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 4,
  },
  subText: {
    color: Colors.TEXT_PRIMARY,
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 10,
  },
  metricBox: {
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderRadius: 10,
    padding: 12,
    marginBottom: 10,
  },
  metricLabel: {
    color: Colors.TEXT_SECONDARY,
    fontSize: 11,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  metricValueRow: { flexDirection: 'row', alignItems: 'baseline', gap: 4 },
  metricValue: {
    color: Colors.TEXT_WHITE,
    fontSize: 20,
    fontWeight: '700',
  },
  metricUnit: { color: Colors.TEXT_SECONDARY, fontSize: 13 },
  metricContext: {
    color: Colors.TEXT_FEATURED_SUB,
    fontSize: 12,
    marginTop: 6,
    lineHeight: 17,
  },
  driver: {
    color: Colors.TEXT_SECONDARY,
    fontSize: 12,
    fontStyle: 'italic',
    marginBottom: 4,
  },
  shortWhy: {
    color: Colors.TEXT_FEATURED_SUB,
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 10,
  },
  questBtn: {
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: 0.5,
    borderColor: 'rgba(255,255,255,0.1)',
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  questBtnText: {
    color: Colors.TEXT_PRIMARY,
    fontSize: 13,
    fontWeight: '500',
  },
});
