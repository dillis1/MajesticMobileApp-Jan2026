/**
 * Plan Screen — Full view on tap
 * Today, This Week, Last Week, Edit Plan, Reminders
 * @see docs/majestic-adaptive-plan-spec-v1.md Section 9
 */

import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Modal,
  TouchableOpacity,
  Switch,
} from 'react-native';
import { HEALTH_COLORS, CARD_BORDER } from '../constants/healthConstants';
import Button from './ui/Button';
import type { PlanId, CompletedMinutes, DailyTargets, WeeklyTargets } from '../types/plan';
import type { PlanDerivedData } from '../hooks/usePlan';
import EditPlanScreen from './EditPlanScreen';

const PLAN_LABELS: Record<PlanId, string> = {
  feel_better: 'Feel Better',
  improve_cardio: 'Improve Cardio Fitness',
  get_stronger: 'Get Stronger',
};

const CATEGORY_LABELS: { key: keyof CompletedMinutes; label: string }[] = [
  { key: 'zone1', label: 'Zone 1' },
  { key: 'zones2to3', label: 'Zones 2–3' },
  { key: 'zones4to5', label: 'Zones 4–5' },
  { key: 'strength', label: 'Strength' },
];

function getCategoryStatus(
  completed: number,
  planned: number,
  isEndOfDay: boolean
): 'completed' | 'in_progress' | 'missed' {
  if (completed >= planned) return 'completed';
  if (isEndOfDay) return 'missed';
  return 'in_progress';
}

interface PlanScreenProps {
  visible: boolean;
  onClose: () => void;
  planId: PlanId;
  zoneData: PlanDerivedData | null;
  onSavePlan: (planId: PlanId, weeklyTargets: WeeklyTargets) => Promise<void>;
}

const PlanScreen: React.FC<PlanScreenProps> = ({
  visible,
  onClose,
  planId,
  zoneData,
  onSavePlan,
}) => {
  const [showEditPlan, setShowEditPlan] = useState(false);
  const [remindersOn, setRemindersOn] = useState(false);
  const [morningOn, setMorningOn] = useState(true);
  const [middayOn, setMiddayOn] = useState(false);
  const [eveningOn, setEveningOn] = useState(false);

  const isEndOfDay = false; // TODO: check if past ~9pm local

  if (!zoneData) {
    return (
      <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
        <View style={styles.modalContainer}>
          <View style={styles.header}>
            <Button title="Done" variant="secondary" onPress={onClose} />
          </View>
          <View style={styles.loading}>
            <Text style={styles.loadingText}>Loading plan...</Text>
          </View>
        </View>
      </Modal>
    );
  }

  const { todayPlanned, todayCompleted, progressTodayPct, thisWeekCompleted, thisWeekTarget, thisWeekStatus, lastWeekCompleted, lastWeekStatus } = zoneData;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalContainer}>
        <View style={styles.header}>
          <Text style={styles.screenTitle}>Plan</Text>
          <Button title="Done" variant="secondary" onPress={onClose} />
        </View>

        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          {/* Plan selector */}
          <View style={styles.planSelector}>
            <Text style={styles.helperText}>This plan stays the same unless you change it.</Text>
            <View style={styles.planChips}>
              {(['feel_better', 'improve_cardio', 'get_stronger'] as PlanId[]).map((id) => (
                <TouchableOpacity
                  key={id}
                  style={[styles.planChip, planId === id && styles.planChipActive]}
                  onPress={() => planId !== id && onSavePlan(id, thisWeekTarget)}
                >
                  <Text style={[styles.planChipText, planId === id && styles.planChipTextActive]}>
                    {PLAN_LABELS[id]}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Today */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Today</Text>
            <Text style={styles.sectionSubtitle}>Planned activity for today</Text>
            {CATEGORY_LABELS.map(({ key, label }) => {
              const planned = todayPlanned[key];
              if (planned <= 0) return null;
              const completed = todayCompleted[key];
              const status = getCategoryStatus(completed, planned, isEndOfDay);
              return (
                <View key={key} style={styles.categoryRow}>
                  <Text style={styles.categoryLabel}>{label}</Text>
                  <Text style={styles.categoryValue}>{Math.round(completed)} / {planned} min</Text>
                  <View style={[styles.statusChip, styles[`status_${status}`]]}>
                    <Text style={styles.statusChipText}>
                      {status === 'completed' ? 'Completed' : status === 'in_progress' ? 'In progress' : 'Missed / behind'}
                    </Text>
                  </View>
                </View>
              );
            })}
            <View style={styles.progressRow}>
              <Text style={styles.progressLabel}>Progress Today</Text>
              <Text style={styles.progressValue}>{Math.round(progressTodayPct)}%</Text>
            </View>
            <Text style={styles.progressCaption}>Based on your recent activity and recovery.</Text>
          </View>

          {/* This Week */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>This Week</Text>
            <Text style={styles.sectionSubtitle}>Progress toward your weekly plan</Text>
            {CATEGORY_LABELS.map(({ key, label }) => {
              const target = thisWeekTarget[key];
              if (target <= 0) return null;
              const completed = thisWeekCompleted[key];
              const remaining = Math.max(0, target - completed);
              const fillPct = target > 0 ? Math.min(100, (completed / target) * 100) : 0;
              return (
                <View key={key} style={styles.weekRow}>
                  <Text style={styles.categoryLabel}>{label}</Text>
                  <Text style={styles.categoryValue}>{Math.round(completed)} / {target} min</Text>
                  <View style={styles.barTrack}>
                    <View style={[styles.barFill, { width: `${fillPct}%` }]} />
                  </View>
                </View>
              );
            })}
            {thisWeekStatus && (
              <View style={styles.statusRow}>
                <Text style={styles.statusLabel}>
                  {thisWeekStatus === 'ahead' ? 'Ahead' : thisWeekStatus === 'behind' ? 'Behind' : 'On track'}
                </Text>
              </View>
            )}
          </View>

          {/* Last Week */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Last Week</Text>
            {CATEGORY_LABELS.map(({ key, label }) => {
              const target = thisWeekTarget[key];
              if (target <= 0) return null;
              const completed = lastWeekCompleted[key];
              return (
                <View key={key} style={styles.weekRow}>
                  <Text style={styles.categoryLabel}>{label}</Text>
                  <Text style={styles.categoryValue}>{Math.round(completed)} / {target} min</Text>
                </View>
              );
            })}
            {lastWeekStatus && (
              <View style={styles.statusRow}>
                <Text style={styles.statusLabel}>
                  {lastWeekStatus === 'above_target' ? 'Above target' : lastWeekStatus === 'slightly_under' ? 'Slightly under target' : 'On target'}
                </Text>
              </View>
            )}
          </View>

          {/* Edit Plan */}
          <View style={styles.section}>
            <Button title="Edit Plan" variant="primary" onPress={() => setShowEditPlan(true)} />
            <Text style={styles.footerNote}>Your plan defines intent. Daily recommendations adapt automatically.</Text>
          </View>

          {/* Reminders */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Reminders</Text>
            <Text style={styles.reminderHelper}>We'll only remind you if you haven't reached today's plan.</Text>
            <View style={styles.reminderRow}>
              <Text style={styles.reminderLabel}>Reminders</Text>
              <Switch value={remindersOn} onValueChange={setRemindersOn} trackColor={{ false: '#555', true: HEALTH_COLORS.readiness.high }} thumbColor="#FFF" />
            </View>
            {remindersOn && (
              <>
                <View style={styles.reminderRow}>
                  <Text style={styles.reminderLabel}>Morning (8–10am)</Text>
                  <Switch value={morningOn} onValueChange={setMorningOn} trackColor={{ false: '#555', true: HEALTH_COLORS.readiness.high }} thumbColor="#FFF" />
                </View>
                <View style={styles.reminderRow}>
                  <Text style={styles.reminderLabel}>Midday (12–2pm)</Text>
                  <Switch value={middayOn} onValueChange={setMiddayOn} trackColor={{ false: '#555', true: HEALTH_COLORS.readiness.high }} thumbColor="#FFF" />
                </View>
                <View style={styles.reminderRow}>
                  <Text style={styles.reminderLabel}>Evening (5–7pm)</Text>
                  <Switch value={eveningOn} onValueChange={setEveningOn} trackColor={{ false: '#555', true: HEALTH_COLORS.readiness.high }} thumbColor="#FFF" />
                </View>
              </>
            )}
          </View>

          <Text style={styles.howItWorks}>How this works — Your plan sets weekly goals. Daily targets adapt based on your Readiness and what you've done so far this week.</Text>
        </ScrollView>
      </View>

      <EditPlanScreen
        visible={showEditPlan}
        onClose={() => setShowEditPlan(false)}
        planId={planId}
        weeklyTargets={thisWeekTarget}
        fourWeekAverage={zoneData.fourWeekAverage}
        onSave={onSavePlan}
      />
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalContainer: {
    flex: 1,
    backgroundColor: '#0D0D0F',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 60,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: CARD_BORDER.borderColor,
  },
  screenTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  scroll: { flex: 1 },
  scrollContent: { padding: 20, paddingBottom: 40 },
  loading: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 16,
  },
  planSelector: {
    marginBottom: 24,
  },
  helperText: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.7)',
    marginBottom: 12,
  },
  planChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  planChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  planChipActive: {
    backgroundColor: HEALTH_COLORS.readiness.high,
  },
  planChipText: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.9)',
  },
  planChipTextActive: {
    color: '#000',
  },
  section: {
    marginBottom: 28,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#FFFFFF',
    marginBottom: 4,
  },
  sectionSubtitle: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.6)',
    marginBottom: 12,
  },
  categoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
    gap: 12,
  },
  categoryLabel: {
    fontSize: 14,
    color: '#FFFFFF',
    width: 90,
  },
  categoryValue: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.9)',
    flex: 1,
  },
  statusChip: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  status_completed: { backgroundColor: 'rgba(34,197,94,0.3)' },
  status_in_progress: { backgroundColor: 'rgba(234,179,8,0.3)' },
  status_missed: { backgroundColor: 'rgba(239,68,68,0.3)' },
  statusChipText: {
    fontSize: 11,
    color: '#FFFFFF',
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
    marginBottom: 4,
  },
  progressLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  progressValue: {
    fontSize: 18,
    fontWeight: '700',
    color: HEALTH_COLORS.readiness.high,
    marginLeft: 8,
  },
  progressCaption: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.5)',
  },
  weekRow: {
    marginBottom: 10,
  },
  barTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.15)',
    marginTop: 4,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    backgroundColor: HEALTH_COLORS.readiness.high,
    borderRadius: 3,
  },
  statusRow: {
    marginTop: 8,
  },
  statusLabel: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.8)',
  },
  footerNote: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.5)',
    marginTop: 12,
  },
  reminderHelper: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.6)',
    marginBottom: 12,
  },
  reminderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
  },
  reminderLabel: {
    fontSize: 15,
    color: '#FFFFFF',
  },
  howItWorks: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.5)',
    lineHeight: 18,
    marginTop: 8,
  },
});

export default PlanScreen;
