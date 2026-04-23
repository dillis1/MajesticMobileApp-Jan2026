import React, { useState } from 'react';
import {
  LayoutAnimation,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  UIManager,
  View,
} from 'react-native';
import type { DailyPlan } from '../../types/dailyPlan';

// Local color tokens — literal hex from Health App v9.html so this card
// visually matches the micro-action tiles above it (see MicroActionsSection)
// without leaking bespoke colors into the shared palette.
const C = {
  CARD_BG: '#12122a',
  BORDER: '#2a2a3a',
  BORDER_OPEN: '#1e1e32',
  ITEM_DIVIDER: '#1a1a2e',
  PILL_INACTIVE_BG: '#1a1a2e',
  PILL_INACTIVE_BORDER: '#2a2a3a',
  PILL_INACTIVE_TEXT: '#555',
  PILL_ACTIVE_BG: '#3b8af5',
  PILL_ACTIVE_TEXT: '#fff',
  TITLE: '#fff',
  BODY: '#aaa',
  RATIONALE: '#555',
  CAT: '#555',
  BLUE: '#3b8af5',
  ICON: '#aaa',
  RED_BG: '#3a1010',
  RED: '#f87171',
  AMBER_BG: '#2a1a00',
  AMBER: '#fbbf24',
  LOW_BG: '#0e2a0e',
  LOW: '#4ade80',
  PRIORITY_DETAIL: '#777',
  TIMESTAMP: '#444',
};

if (
  Platform.OS === 'android' &&
  UIManager.setLayoutAnimationEnabledExperimental
) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

interface Props {
  plan: DailyPlan;
}

type Tab = 'today' | 'weekly' | 'priorities';

export default function FullHealthPlan({ plan }: Props) {
  const [expanded, setExpanded] = useState(false);
  const [tab, setTab] = useState<Tab>('today');

  const handleToggle = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    // Match v9's togglePlan(): always reset to Today when opening.
    if (!expanded) setTab('today');
    setExpanded(v => !v);
  };

  return (
    <View style={styles.card}>
      <TouchableOpacity
        activeOpacity={0.75}
        onPress={handleToggle}
        style={[styles.header, expanded && styles.headerOpen]}
      >
        <Text style={styles.headerTitle}>Your Full Health Plan</Text>
        {/* ∨ collapsed, ∧ expanded — see v9 #plan-icon. */}
        <Text style={styles.headerIcon}>{expanded ? '∧' : '∨'}</Text>
      </TouchableOpacity>

      {expanded && (
        <>
          <PillBar tab={tab} setTab={setTab} />
          <View style={styles.pane}>
            {tab === 'today' && (
              <TodayPane
                items={plan.daily_plan ?? []}
                onNext={() => setTab('weekly')}
              />
            )}
            {tab === 'weekly' && (
              <WeeklyPane
                items={plan.weekly_plan ?? []}
                onNext={() => setTab('priorities')}
              />
            )}
            {tab === 'priorities' && (
              <PrioritiesPane
                drivers={plan.health_drivers ?? []}
                generatedAt={plan.generated_at}
              />
            )}
          </View>
        </>
      )}
    </View>
  );
}

// ---------- Pill bar ----------

function PillBar({ tab, setTab }: { tab: Tab; setTab: (t: Tab) => void }) {
  return (
    <View style={styles.pillBar}>
      <Pill label="Today" active={tab === 'today'} onPress={() => setTab('today')} />
      <Pill label="Weekly" active={tab === 'weekly'} onPress={() => setTab('weekly')} />
      <Pill label="Priorities" active={tab === 'priorities'} onPress={() => setTab('priorities')} />
    </View>
  );
}

function Pill({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity
      activeOpacity={0.7}
      onPress={onPress}
      style={[styles.pill, active ? styles.pillActive : styles.pillInactive]}
    >
      <Text style={active ? styles.pillTextActive : styles.pillTextInactive}>
        {label}
      </Text>
    </TouchableOpacity>
  );
}

// ---------- Panes ----------

function TodayPane({
  items,
  onNext,
}: {
  items: DailyPlan['daily_plan'];
  onNext: () => void;
}) {
  return (
    <>
      {items.map((item, i) => (
        <ActionItem
          key={i}
          category={item.category}
          priority={item.priority}
          title={item.title}
          body={item.action}
          rationale={item.reason}
          isLast={i === items.length - 1}
        />
      ))}
      <NextLink label="Weekly Strategy →" onPress={onNext} />
    </>
  );
}

function WeeklyPane({
  items,
  onNext,
}: {
  items: DailyPlan['weekly_plan'];
  onNext: () => void;
}) {
  return (
    <>
      {items.map((item, i) => (
        <ActionItem
          key={i}
          category={item.category}
          priority={item.priority}
          title={item.title}
          body={item.strategy}
          rationale={item.reason}
          isLast={i === items.length - 1}
        />
      ))}
      <NextLink label="Priorities →" onPress={onNext} />
    </>
  );
}

function PrioritiesPane({
  drivers,
  generatedAt,
}: {
  drivers: DailyPlan['health_drivers'];
  generatedAt?: string;
}) {
  return (
    <>
      {drivers.map((d, i) => (
        <PriorityItem
          key={i}
          rank={d.rank}
          title={d.driver}
          evidence={d.evidence ?? []}
          isLast={i === drivers.length - 1}
        />
      ))}
      {formatGeneratedAt(generatedAt) && (
        <View style={styles.timestampRow}>
          <Text style={styles.timestampText}>
            Generated {formatGeneratedAt(generatedAt)}
          </Text>
        </View>
      )}
    </>
  );
}

// ---------- Items ----------

function ActionItem({
  category,
  priority,
  title,
  body,
  rationale,
  isLast,
}: {
  category: string;
  priority: string;
  title: string;
  body: string;
  rationale: string;
  isLast: boolean;
}) {
  const badge = priorityBadgeStyle(priority);
  return (
    <View style={[styles.actionItem, isLast && styles.actionItemLast]}>
      <View style={styles.actionHeader}>
        <Text style={styles.actionCat}>{category}</Text>
        <View style={[styles.badge, { backgroundColor: badge.bg }]}>
          <Text style={[styles.badgeText, { color: badge.fg }]}>{priority}</Text>
        </View>
      </View>
      <Text style={styles.actionTitle}>{title}</Text>
      <Text style={styles.actionBody}>{body}</Text>
      <Text style={styles.actionRationale}>{rationale}</Text>
    </View>
  );
}

function PriorityItem({
  rank,
  title,
  evidence,
  isLast,
}: {
  rank: number;
  title: string;
  evidence: string[];
  isLast: boolean;
}) {
  return (
    <View style={[styles.priorityItem, isLast && styles.priorityItemLast]}>
      <Text style={styles.priorityRank}>{`#${rank}`}</Text>
      <Text style={styles.priorityTitle}>{title}</Text>
      {evidence.length > 0 && (
        <Text style={styles.priorityDetail}>
          {evidence.map(e => `· ${e}`).join('\n')}
        </Text>
      )}
    </View>
  );
}

// ---------- Next link ----------

function NextLink({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <View style={styles.nextLinkRow}>
      <TouchableOpacity activeOpacity={0.6} onPress={onPress}>
        <Text style={styles.nextLinkText}>{label}</Text>
      </TouchableOpacity>
    </View>
  );
}

// ---------- Helpers ----------

function priorityBadgeStyle(priority: string): { bg: string; fg: string } {
  const p = (priority || '').toLowerCase();
  if (p === 'high') return { bg: C.RED_BG, fg: C.RED };
  if (p === 'medium') return { bg: C.AMBER_BG, fg: C.AMBER };
  // Server may send 'low' or anything else — fall back to green.
  return { bg: C.LOW_BG, fg: C.LOW };
}

function formatGeneratedAt(iso?: string): string | null {
  if (!iso) return null;
  try {
    return new Date(iso).toLocaleString('en-US', {
      month: 'numeric',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return iso;
  }
}

// ---------- Styles ----------

const styles = StyleSheet.create({
  card: {
    backgroundColor: C.CARD_BG,
    borderWidth: 0.5,
    borderColor: C.BORDER,
    borderRadius: 14,
    marginBottom: 12,
    overflow: 'hidden',
  },

  // Header
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  headerOpen: {
    borderBottomWidth: 0.5,
    borderBottomColor: C.BORDER_OPEN,
  },
  headerTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: C.TITLE,
  },
  headerIcon: {
    fontSize: 16,
    color: C.ICON,
  },

  // Pill bar
  pillBar: {
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: C.CARD_BG,
    borderBottomWidth: 0.5,
    borderBottomColor: C.BORDER_OPEN,
  },
  pill: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 7,
    paddingHorizontal: 6,
    borderRadius: 999,
    borderWidth: 0.5,
  },
  pillActive: {
    backgroundColor: C.PILL_ACTIVE_BG,
    borderColor: C.PILL_ACTIVE_BG,
  },
  pillInactive: {
    backgroundColor: C.PILL_INACTIVE_BG,
    borderColor: C.PILL_INACTIVE_BORDER,
  },
  pillTextActive: {
    fontSize: 12,
    fontWeight: '600',
    color: C.PILL_ACTIVE_TEXT,
  },
  pillTextInactive: {
    fontSize: 12,
    fontWeight: '500',
    color: C.PILL_INACTIVE_TEXT,
  },

  // Pane wrapper
  pane: {
    padding: 14,
  },

  // Action item (Today/Weekly)
  actionItem: {
    marginBottom: 16,
    paddingBottom: 16,
    borderBottomWidth: 0.5,
    borderBottomColor: C.ITEM_DIVIDER,
  },
  actionItemLast: {
    marginBottom: 0,
    paddingBottom: 0,
    borderBottomWidth: 0,
  },
  actionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
  },
  actionCat: {
    fontSize: 9,
    fontWeight: '700',
    color: C.CAT,
    letterSpacing: 0.9,
    textTransform: 'uppercase',
  },
  badge: {
    borderRadius: 4,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  badgeText: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  actionTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: C.TITLE,
    lineHeight: 18,
    marginBottom: 5,
  },
  actionBody: {
    fontSize: 12,
    color: C.BODY,
    lineHeight: 19,
    marginBottom: 5,
  },
  actionRationale: {
    fontSize: 11,
    color: C.RATIONALE,
    fontStyle: 'italic',
    lineHeight: 17,
  },

  // Priority item
  priorityItem: {
    borderLeftWidth: 2,
    borderLeftColor: C.BLUE,
    paddingLeft: 10,
    marginBottom: 16,
  },
  priorityItemLast: {
    marginBottom: 0,
  },
  priorityRank: {
    fontSize: 11,
    fontWeight: '700',
    color: C.BLUE,
  },
  priorityTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: C.TITLE,
    marginBottom: 4,
  },
  priorityDetail: {
    fontSize: 11,
    color: C.PRIORITY_DETAIL,
    lineHeight: 17,
  },

  // Next link (Today / Weekly footer)
  nextLinkRow: {
    marginTop: 18,
    paddingTop: 14,
    borderTopWidth: 0.5,
    borderTopColor: C.BORDER_OPEN,
    alignItems: 'flex-end',
  },
  nextLinkText: {
    fontSize: 12,
    color: C.BLUE,
  },

  // Timestamp (Priorities footer)
  timestampRow: {
    marginTop: 18,
    paddingTop: 14,
    borderTopWidth: 0.5,
    borderTopColor: C.ITEM_DIVIDER,
    alignItems: 'center',
  },
  timestampText: {
    fontSize: 11,
    color: C.TIMESTAMP,
  },
});
