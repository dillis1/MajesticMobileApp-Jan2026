import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Colors, Radii, Typography } from '../../constants/designTokens';
import type { DailyPlan } from '../../types/dailyPlan';

interface Props {
  plan: DailyPlan;
}

export default function FullHealthPlan({ plan }: Props) {
  const [expanded, setExpanded] = useState(false);

  const formatGeneratedAt = (iso?: string): string | null => {
    if (!iso) return null;
    try {
      return new Date(iso).toLocaleString();
    } catch {
      return iso;
    }
  };

  return (
    <View style={styles.card}>
      <TouchableOpacity
        style={styles.header}
        activeOpacity={0.75}
        onPress={() => setExpanded(v => !v)}
      >
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Your Full Health Plan</Text>
          <Text style={styles.subtitle}>
            {expanded ? 'Tap to collapse' : 'Tap to expand'}
          </Text>
        </View>
        <Text style={styles.chevron}>{expanded ? '⌄' : '›'}</Text>
      </TouchableOpacity>

      {expanded && (
        <View style={styles.body}>
          {plan.health_drivers?.length > 0 && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Top Priorities</Text>
              {plan.health_drivers.map(d => (
                <View key={d.rank} style={styles.driverRow}>
                  <View style={styles.rankBadge}>
                    <Text style={styles.rankText}>{d.rank}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.driverName}>{d.driver}</Text>
                    {d.evidence?.map((e, i) => (
                      <Text key={i} style={styles.evidence}>• {e}</Text>
                    ))}
                  </View>
                </View>
              ))}
            </View>
          )}

          {plan.daily_plan?.length > 0 && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Today's Plan</Text>
              {plan.daily_plan.map((item, i) => (
                <View key={i} style={styles.planItem}>
                  <View style={styles.planItemHeader}>
                    <Text style={styles.categoryTag}>{item.category}</Text>
                    <Text style={[styles.priorityTag, priorityStyle(item.priority)]}>
                      {item.priority}
                    </Text>
                  </View>
                  <Text style={styles.planItemTitle}>{item.title}</Text>
                  <Text style={styles.planItemBody}>{item.action}</Text>
                  <Text style={styles.planItemReason}>{item.reason}</Text>
                </View>
              ))}
            </View>
          )}

          {plan.weekly_plan?.length > 0 && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Weekly Strategy</Text>
              {plan.weekly_plan.map((item, i) => (
                <View key={i} style={styles.planItem}>
                  <View style={styles.planItemHeader}>
                    <Text style={styles.categoryTag}>{item.category}</Text>
                    <Text style={[styles.priorityTag, priorityStyle(item.priority)]}>
                      {item.priority}
                    </Text>
                  </View>
                  <Text style={styles.planItemTitle}>{item.title}</Text>
                  <Text style={styles.planItemBody}>{item.strategy}</Text>
                  <Text style={styles.planItemReason}>{item.reason}</Text>
                </View>
              ))}
            </View>
          )}

          {formatGeneratedAt(plan.generated_at) && (
            <Text style={styles.timestamp}>
              Generated {formatGeneratedAt(plan.generated_at)}
            </Text>
          )}
        </View>
      )}
    </View>
  );
}

function priorityStyle(priority: string) {
  const p = (priority || '').toLowerCase();
  if (p === 'high') return { color: '#f87171', borderColor: '#3a1a1a', backgroundColor: '#2a0e0e' };
  if (p === 'medium') return { color: '#fbbf24', borderColor: '#3a2a1a', backgroundColor: '#2a1e0e' };
  return { color: '#4ade80', borderColor: '#1a3a1a', backgroundColor: '#0e2a0e' };
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.BG_CARD,
    borderWidth: 0.5,
    borderColor: Colors.BORDER_DEFAULT,
    borderRadius: Radii.TILE,
    marginBottom: 12,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
  },
  title: {
    fontSize: Typography.FONT_ITEM_TITLE,
    color: Colors.TEXT_WHITE,
    fontWeight: '600',
  },
  subtitle: {
    fontSize: Typography.FONT_ITEM_DESC,
    color: Colors.TEXT_SECONDARY,
    marginTop: 2,
  },
  chevron: {
    color: Colors.TEXT_TERTIARY,
    fontSize: 22,
    lineHeight: 24,
  },
  body: {
    paddingHorizontal: 16,
    paddingBottom: 16,
    borderTopWidth: 0.5,
    borderTopColor: Colors.BORDER_SUBTLE,
    paddingTop: 14,
  },
  section: { marginBottom: 18 },
  sectionTitle: {
    fontSize: Typography.FONT_SECTION,
    color: Colors.TEXT_SECONDARY,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 10,
  },
  driverRow: {
    flexDirection: 'row',
    gap: 10,
    paddingVertical: 8,
    borderLeftWidth: 2,
    borderLeftColor: Colors.BLUE,
    paddingLeft: 10,
    marginBottom: 8,
  },
  rankBadge: {
    width: 22, height: 22, borderRadius: 11,
    backgroundColor: '#0e1f3a',
    alignItems: 'center', justifyContent: 'center',
  },
  rankText: { color: Colors.BLUE, fontSize: 11, fontWeight: '700' },
  driverName: {
    color: Colors.TEXT_WHITE, fontSize: 14, fontWeight: '600', marginBottom: 4,
  },
  evidence: {
    color: Colors.TEXT_SECONDARY, fontSize: 12, lineHeight: 17,
  },
  planItem: {
    paddingVertical: 10,
    borderBottomWidth: 0.5,
    borderBottomColor: Colors.BORDER_SUBTLE,
  },
  planItemHeader: {
    flexDirection: 'row', gap: 6, marginBottom: 6,
  },
  categoryTag: {
    color: Colors.TEXT_SECONDARY,
    fontSize: 10,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  priorityTag: {
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 0.5,
    overflow: 'hidden',
  },
  planItemTitle: {
    color: Colors.TEXT_WHITE, fontSize: 14, fontWeight: '600', marginBottom: 4,
  },
  planItemBody: {
    color: Colors.TEXT_PRIMARY, fontSize: 13, lineHeight: 18, marginBottom: 4,
  },
  planItemReason: {
    color: Colors.TEXT_SECONDARY, fontSize: 12, lineHeight: 17, fontStyle: 'italic',
  },
  timestamp: {
    color: Colors.TEXT_TERTIARY,
    fontSize: 11,
    textAlign: 'center',
    marginTop: 6,
  },
});
