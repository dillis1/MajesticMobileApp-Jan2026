/**
 * Plan Screen — Full view on tap
 * Today, This Week, Last Week, Edit Plan, Reminders
 * @see docs/majestic-adaptive-plan-spec-v1.md Section 9
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Modal,
  TouchableOpacity,
  Pressable,
  SafeAreaView,
  Alert,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import notifee, { AuthorizationStatus } from '@notifee/react-native';
import { ActivityNotificationService } from '../services/ActivityNotificationService';

const HORIZONTAL_PADDING = 16;
import { HEALTH_COLORS, CARD_BORDER } from '../constants/healthConstants';

/** iOS-style pill toggle — controllable hitbox, no native Switch quirks */
const Toggle = ({
  value,
  onChange,
}: {
  value: boolean;
  onChange: (v: boolean) => void;
}) => (
  <Pressable
    onPress={() => onChange(!value)}
    hitSlop={12}
    accessibilityRole="switch"
    accessibilityState={{ checked: value }}
    style={{
      width: 44,
      height: 26,
      borderRadius: 13,
      backgroundColor: value ? '#34C759' : '#E5E5EA',
      padding: 3,
      justifyContent: 'center',
    }}
  >
    <View
      style={{
        width: 20,
        height: 20,
        borderRadius: 10,
        backgroundColor: 'white',
        transform: [{ translateX: value ? 18 : 0 }],
      }}
    />
  </Pressable>
);
import Button from './ui/Button';
import SFIcon from './ui/SFIcon';
import type { SFIconName } from './ui/SFIcon';
import type { PlanId, CompletedMinutes, DailyTargets, WeeklyTargets } from '../types/plan';
import type { PlanDerivedData } from '../hooks/usePlan';
import EditPlanScreen from './EditPlanScreen';

const PLAN_CARDS: { id: PlanId; title: string; subtitle: string }[] = [
  {
    id: 'improve_cardio',
    title: 'Improve Cardio Fitness',
    subtitle: 'Increase aerobic capacity and raise VO₂max',
  },
  {
    id: 'get_stronger',
    title: 'Get Stronger',
    subtitle: 'Build strength and durability',
  },
  {
    id: 'feel_better',
    title: 'Feel Better',
    subtitle: 'Prioritize energy and consistency',
  },
];
const CHEVRON_RIGHT = 'chevron.right' as SFIconName;

const CATEGORY_LABELS: { key: keyof CompletedMinutes; label: string; sublabel?: string }[] = [
  { key: 'zone1', label: 'Light', sublabel: '(Zone 1)' },
  { key: 'zones2to3', label: 'Moderate', sublabel: '(Zones 2–3)' },
  { key: 'zones4to5', label: 'Vigorous', sublabel: '(Zones 4–5)' },
  { key: 'strength', label: 'Strength' },
];

const formatSteps = (n: number): string => Math.round(n).toLocaleString('en-US');

interface PlanScreenProps {
  visible: boolean;
  onClose: () => void;
  planId: PlanId;
  planState: { userHasOverridden?: boolean } | null;
  zoneData: PlanDerivedData | null;
  onSavePlan: (planId: PlanId, weeklyTargets: WeeklyTargets, options?: { userHasOverridden?: boolean }) => Promise<void>;
  getRecommendedTargets: (planId: PlanId) => WeeklyTargets;
  resetToRecommended: () => Promise<void>;
  onRefetch?: () => Promise<void>;
}

const PlanScreen: React.FC<PlanScreenProps> = ({
  visible,
  onClose,
  planId,
  planState,
  zoneData,
  onSavePlan,
  getRecommendedTargets,
  resetToRecommended,
  onRefetch,
}) => {
  const [showEditPlan, setShowEditPlan] = useState(false);
  const [showPlanInfo, setShowPlanInfo] = useState(false);

  useEffect(() => {
    if (visible && onRefetch) onRefetch();
  }, [visible, onRefetch]);
  const [remindersOn, setRemindersOn] = useState(false);
  const [morningOn, setMorningOn] = useState(true);
  const [middayOn, setMiddayOn] = useState(true);
  const [eveningOn, setEveningOn] = useState(true);

  // Load persisted notification prefs on mount
  useEffect(() => {
    ActivityNotificationService.loadPrefs().then(prefs => {
      setRemindersOn(prefs.masterOn);
      setMorningOn(prefs.morningOn);
      setMiddayOn(prefs.middayOn);
      setEveningOn(prefs.eveningOn);
    }).catch(() => {});
  }, []);

  // Save prefs whenever any toggle changes
  const savePrefs = useCallback((master: boolean, morning: boolean, midday: boolean, evening: boolean) => {
    ActivityNotificationService.savePrefs({
      masterOn: master,
      morningOn: morning,
      middayOn: midday,
      eveningOn: evening,
    });
  }, []);

  // Handle master toggle with permission check
  const handleMasterToggle = useCallback(async (value: boolean) => {
    if (value) {
      const settings = await notifee.getNotificationSettings();
      if (settings.authorizationStatus === AuthorizationStatus.AUTHORIZED) {
        setRemindersOn(true);
        savePrefs(true, morningOn, middayOn, eveningOn);
      } else if (settings.authorizationStatus === AuthorizationStatus.NOT_DETERMINED) {
        const result = await notifee.requestPermission();
        if (result.authorizationStatus === AuthorizationStatus.AUTHORIZED) {
          setRemindersOn(true);
          savePrefs(true, morningOn, middayOn, eveningOn);
        }
      } else {
        Alert.alert('Notifications blocked', 'Enable notifications for Majestic in Settings to use reminders.');
      }
    } else {
      setRemindersOn(false);
      savePrefs(false, morningOn, middayOn, eveningOn);
    }
  }, [morningOn, middayOn, eveningOn, savePrefs]);

  if (!zoneData) {
    return (
      <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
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

  const {
    todayPlanned,
    todayCompleted,
    progressTodayPct,
    thisWeekCompleted,
    thisWeekTarget,
    thisWeekStatus,
    lastWeekCompleted,
    lastWeekStatus,
    stepsToday,
    stepsThisWeek,
    stepsLastWeek,
    stepsTargetWeekly,
    stepsTargetDaily,
    stepsDataAvailable,
    stepsFourWeekAverage,
  } = zoneData;

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
      <View style={styles.modalContainer}>
        <View style={styles.header}>
          <Text style={styles.screenTitle}>Plan</Text>
          <Button title="Done" variant="secondary" onPress={onClose} />
        </View>

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* Adaptive Plan header + cards */}
          <View style={styles.adaptiveHeader}>
            <View style={styles.adaptiveHeaderRow}>
              <Text style={styles.adaptiveTitle}>Adaptive Plan</Text>
              <Pressable
                onPress={() => setShowPlanInfo(true)}
                hitSlop={10}
                style={styles.adaptiveInfoButton}
                accessibilityRole="button"
                accessibilityLabel="How your plan works"
              >
                <Text style={styles.adaptiveInfoIcon}>ⓘ</Text>
              </Pressable>
            </View>
            <Text style={styles.adaptiveSubtitle}>Personalized to your current fitness</Text>
          </View>
          <View style={styles.planCards}>
            {PLAN_CARDS.map(({ id, title, subtitle }) => {
              const isSelected = planId === id;
              return (
                <TouchableOpacity
                  key={id}
                  activeOpacity={0.85}
                  style={[styles.planCard, isSelected && styles.planCardSelected]}
                  onPress={() => planId !== id && onSavePlan(id, getRecommendedTargets(id), { userHasOverridden: false })}
                >
                  <LinearGradient
                    colors={
                      isSelected
                        ? ['rgba(36, 54, 88, 0.75)', 'rgba(22, 30, 52, 0.85)']
                        : ['rgba(30, 32, 38, 0.85)', 'rgba(20, 22, 28, 0.95)']
                    }
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.planCardGradient}
                  >
                    {isSelected && <View style={styles.planCardGlow} />}
                    <View style={styles.planCardContent}>
                      <View style={styles.planCardText}>
                        <Text style={styles.planCardTitle}>{title}</Text>
                        <Text style={styles.planCardSubtitle}>{subtitle}</Text>
                      </View>
                    </View>
                  </LinearGradient>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Today */}
          <View style={[styles.section, styles.sectionFirst]}>
            <Text style={styles.sectionTitle}>Today</Text>
            {CATEGORY_LABELS.map(({ key, label, sublabel }) => {
              const planned = todayPlanned[key];
              if (planned <= 0) return null;
              const completed = todayCompleted[key];
              const fillPct = planned > 0 ? Math.min(100, (completed / planned) * 100) : 0;
              return (
                <View key={key} style={styles.weekRow}>
                  <View style={styles.categoryRow}>
                    <Text style={styles.categoryLabel}>
                      {label}{sublabel ? <Text style={styles.categoryLabelSub}> {sublabel}</Text> : null}
                    </Text>
                    <Text style={styles.categoryValue}>{Math.round(completed)} / {planned} min</Text>
                  </View>
                  <View style={styles.barTrack}>
                    <View style={[styles.barFill, { width: `${fillPct}%` }]} />
                  </View>
                </View>
              );
            })}
            {stepsTargetWeekly > 0 && stepsDataAvailable && (
              <View style={styles.weekRow}>
                <View style={styles.categoryRow}>
                  <Text style={styles.categoryLabel}>Steps</Text>
                  <Text style={styles.categoryValue}>
                    {stepsDataAvailable
                      ? `${formatSteps(stepsToday)} / ${formatSteps(stepsTargetDaily)}`
                      : 'Unavailable —'}
                  </Text>
                </View>
                {stepsDataAvailable && (
                  <View style={styles.barTrack}>
                    <View
                      style={[
                        styles.barFill,
                        {
                          width: `${Math.min(100, (stepsToday / stepsTargetDaily) * 100)}%`,
                        },
                      ]}
                    />
                  </View>
                )}
              </View>
            )}
            <View style={styles.progressRow}>
              <Text style={styles.progressLabel}>Progress Today</Text>
              <Text style={styles.progressValue}>{Math.round(progressTodayPct)}%</Text>
            </View>
            <Text style={styles.progressCaption}>Daily training minutes adjust based on Readiness; steps stay at weekly ÷ 7.</Text>
          </View>

          {/* This Week */}
          <View style={styles.section}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionTitle}>This Week</Text>
              {thisWeekStatus && (
                <Text style={styles.statusInline}>
                  {' · '}{thisWeekStatus === 'ahead' ? 'Ahead' : thisWeekStatus === 'behind' ? 'Behind' : 'On track'}
                </Text>
              )}
            </View>
            {CATEGORY_LABELS.map(({ key, label, sublabel }) => {
              const target = thisWeekTarget[key];
              if (target <= 0) return null;
              const completed = thisWeekCompleted[key];
              const fillPct = target > 0 ? Math.min(100, (completed / target) * 100) : 0;
              return (
                <View key={key} style={styles.weekRow}>
                  <View style={styles.categoryRow}>
                    <Text style={styles.categoryLabel}>
                      {label}{sublabel ? <Text style={styles.categoryLabelSub}> {sublabel}</Text> : null}
                    </Text>
                    <Text style={styles.categoryValue}>{Math.round(completed)} / {target} min</Text>
                  </View>
                  <View style={styles.barTrack}>
                    <View style={[styles.barFill, { width: `${fillPct}%` }]} />
                  </View>
                </View>
              );
            })}
            {stepsTargetWeekly > 0 && stepsDataAvailable && (
              <View style={styles.weekRow}>
                <View style={styles.categoryRow}>
                  <Text style={styles.categoryLabel}>Steps</Text>
                  <Text style={styles.categoryValue}>
                    {stepsDataAvailable
                      ? `${formatSteps(stepsThisWeek)} / ${formatSteps(stepsTargetWeekly)}`
                      : 'Unavailable —'}
                  </Text>
                </View>
                {stepsDataAvailable && (
                  <View style={styles.barTrack}>
                    <View
                      style={[
                        styles.barFill,
                        {
                          width: `${Math.min(100, (stepsThisWeek / stepsTargetWeekly) * 100)}%`,
                        },
                      ]}
                    />
                  </View>
                )}
              </View>
            )}
          </View>

          {/* Last Week */}
          <View style={styles.section}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionTitle}>Last Week</Text>
              {lastWeekStatus && (
                <Text style={styles.statusInline}>
                  {' · '}{lastWeekStatus === 'above_target' ? 'Above Target' : lastWeekStatus === 'slightly_under' ? 'Slightly Under Target' : 'On Target'}
                </Text>
              )}
            </View>
            {CATEGORY_LABELS.map(({ key, label, sublabel }) => {
              const target = thisWeekTarget[key];
              if (target <= 0) return null;
              const completed = lastWeekCompleted[key];
              const fillPct = target > 0 ? Math.min(100, (completed / target) * 100) : 0;
              return (
                <View key={key} style={styles.weekRow}>
                  <View style={styles.categoryRow}>
                    <Text style={styles.categoryLabel}>
                      {label}{sublabel ? <Text style={styles.categoryLabelSub}> {sublabel}</Text> : null}
                    </Text>
                    <Text style={styles.categoryValue}>{Math.round(completed)} / {target} min</Text>
                  </View>
                  <View style={styles.barTrack}>
                    <View style={[styles.barFill, { width: `${fillPct}%` }]} />
                  </View>
                </View>
              );
            })}
            {stepsTargetWeekly > 0 && stepsDataAvailable && (
              <View style={styles.weekRow}>
                <View style={styles.categoryRow}>
                  <Text style={styles.categoryLabel}>Steps</Text>
                  <Text style={styles.categoryValue}>
                    {stepsDataAvailable
                      ? `${formatSteps(stepsLastWeek)} / ${formatSteps(stepsTargetWeekly)}`
                      : 'Unavailable —'}
                  </Text>
                </View>
                {stepsDataAvailable && (
                  <View style={styles.barTrack}>
                    <View
                      style={[
                        styles.barFill,
                        {
                          width: `${Math.min(100, (stepsLastWeek / stepsTargetWeekly) * 100)}%`,
                        },
                      ]}
                    />
                  </View>
                )}
              </View>
            )}
          </View>

          {/* Edit Plan */}
          <View style={styles.section}>
            <Button title="Edit Plan" variant="primary" onPress={() => setShowEditPlan(true)} />
          </View>

          {/* Reminders (inside ScrollView) */}
          <View style={styles.remindersSection}>
              <Pressable style={styles.remindersHeaderRow} onPress={() => handleMasterToggle(!remindersOn)}>
                <Text style={styles.sectionTitle}>Reminders</Text>
                <Toggle value={remindersOn} onChange={handleMasterToggle} />
              </Pressable>
              {remindersOn && (
                <>
                  <Text style={styles.reminderHelper}>Get reminders for today's plan</Text>
                  <Pressable style={styles.reminderRow} onPress={() => { setMorningOn(v => { savePrefs(remindersOn, !v, middayOn, eveningOn); return !v; }); }}>
                    <Text style={styles.reminderLabel}>Morning (8–10am)</Text>
                    <Toggle value={morningOn} onChange={(v) => { setMorningOn(v); savePrefs(remindersOn, v, middayOn, eveningOn); }} />
                  </Pressable>
                  <Pressable style={styles.reminderRow} onPress={() => { setMiddayOn(v => { savePrefs(remindersOn, morningOn, !v, eveningOn); return !v; }); }}>
                    <Text style={styles.reminderLabel}>Midday (12–2pm)</Text>
                    <Toggle value={middayOn} onChange={(v) => { setMiddayOn(v); savePrefs(remindersOn, morningOn, v, eveningOn); }} />
                  </Pressable>
                  <Pressable style={styles.reminderRow} onPress={() => { setEveningOn(v => { savePrefs(remindersOn, morningOn, middayOn, !v); return !v; }); }}>
                    <Text style={styles.reminderLabel}>Evening (5–8pm)</Text>
                    <Toggle value={eveningOn} onChange={(v) => { setEveningOn(v); savePrefs(remindersOn, morningOn, middayOn, v); }} />
                  </Pressable>
                </>
              )}
          </View>
        </ScrollView>
      </View>

      <Modal
        visible={showPlanInfo}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => setShowPlanInfo(false)}
      >
        <SafeAreaView style={styles.infoSheetScreen}>
          <View style={styles.infoSheetTopBar}>
            <Pressable
              onPress={() => setShowPlanInfo(false)}
              hitSlop={10}
              style={styles.infoSheetCloseButton}
              accessibilityRole="button"
              accessibilityLabel="Close"
            >
              <Text style={styles.infoSheetCloseIcon}>×</Text>
            </Pressable>
            <Text style={styles.infoSheetKicker}>PLAN</Text>
            <View style={styles.infoSheetTopSpacer} />
          </View>
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.infoSheetContent}
          >
            <Text style={styles.infoSheetTitleLarge}>How Your Plan Works</Text>
            <LinearGradient
              colors={['rgba(30, 36, 48, 0.85)', 'rgba(18, 20, 28, 0.95)']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.infoHero}
            >
              <Text style={styles.infoHeroBadge}>Adaptive Plan</Text>
              <Text style={styles.infoHeroTitle}>Adaptive to your fitness and recovery</Text>
              <Text style={styles.infoHeroSubtitle}>
                Weekly targets from VO₂max • Daily targets adjust with Readiness
              </Text>
            </LinearGradient>

            <View style={styles.infoSection}>
              <Text style={styles.infoSectionTitle}>What It Does</Text>
              <Text style={styles.infoBody}>
                Your plan adapts to your fitness and recovery to guide how much effort makes sense each day.
              </Text>
              <Text style={styles.infoBody}>
                It’s designed to improve performance without pushing beyond what your body is ready for.
              </Text>
            </View>

            <View style={styles.infoSection}>
              <Text style={styles.infoSectionTitle}>Weekly Plan</Text>
              <Text style={styles.infoBody}>
                Your weekly targets are set using your VO₂max — the most widely used measure of cardiovascular fitness.
              </Text>
              <Text style={styles.infoBody}>
                VO₂max reflects how efficiently your body uses oxygen during exercise and is a strong overall indicator
                of aerobic capacity.
              </Text>
            </View>

            <View style={styles.infoSection}>
              <Text style={styles.infoSectionTitle}>Daily Plan</Text>
              <Text style={styles.infoBody}>
                Each day’s targets come from your weekly plan.
              </Text>
              <Text style={styles.infoBody}>
                They automatically adjust based on your Readiness, which reflects recovery, sleep, and overall strain —
                so training matches how prepared your body is today.
              </Text>
            </View>

          </ScrollView>
        </SafeAreaView>
      </Modal>

      <EditPlanScreen
        visible={showEditPlan}
        onClose={() => setShowEditPlan(false)}
        planId={planId}
        weeklyTargets={thisWeekTarget}
        fourWeekAverage={zoneData.fourWeekAverage}
        stepsFourWeekAverage={zoneData.stepsFourWeekAverage}
        stepsDataAvailable={zoneData.stepsDataAvailable}
        getRecommendedTargets={getRecommendedTargets}
        resetToRecommended={resetToRecommended}
        userHasOverridden={planState?.userHasOverridden}
        onSave={(planId, targets) => onSavePlan(planId, targets, { userHasOverridden: true })}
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
    paddingHorizontal: HORIZONTAL_PADDING,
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
  scrollContent: { paddingHorizontal: HORIZONTAL_PADDING, paddingTop: 20, paddingBottom: 40 },
  loading: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 16,
  },
  adaptiveHeader: {
    marginBottom: 16,
  },
  adaptiveHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  adaptiveTitle: {
    fontSize: 23,
    fontWeight: '600',
    color: '#FFFFFF',
    marginBottom: 6,
  },
  adaptiveInfoButton: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  adaptiveInfoIcon: {
    fontSize: 16,
    color: 'rgba(255,255,255,0.75)',
  },
  adaptiveSubtitle: {
    fontSize: 16,
    color: 'rgba(255,255,255,0.75)',
    marginBottom: 6,
  },
  adaptiveMeta: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.58)',
  },
  planCards: {
    gap: 12,
    marginBottom: 24,
  },
  planCard: {
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  planCardSelected: {
    borderWidth: 2,
    borderColor: HEALTH_COLORS.primary,
    shadowColor: HEALTH_COLORS.primary,
    shadowOpacity: 0.18,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  planCardGradient: {
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  planCardGlow: {
    position: 'absolute',
    top: 2,
    bottom: 2,
    left: 2,
    right: 2,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(90, 150, 255, 0.25)',
  },
  planCardContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  planCardText: {
    flex: 1,
  },
  planCardTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: '#FFFFFF',
    marginBottom: 4,
  },
  planCardSubtitle: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.7)',
  },
  infoSheetScreen: {
    flex: 1,
    backgroundColor: '#0D0D0F',
  },
  infoSheetTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 6,
    paddingBottom: 8,
  },
  infoSheetCloseButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoSheetCloseIcon: {
    fontSize: 26,
    color: '#FFFFFF',
  },
  infoSheetKicker: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 1.5,
    color: 'rgba(255,255,255,0.6)',
  },
  infoSheetTopSpacer: {
    width: 36,
    height: 36,
  },
  infoSheetContent: {
    paddingHorizontal: 22,
    paddingBottom: 40,
  },
  infoSheetTitleLarge: {
    fontSize: 30,
    fontWeight: '700',
    letterSpacing: -0.5,
    color: '#FFFFFF',
    marginBottom: 24,
  },
  infoHero: {
    borderRadius: 22,
    paddingHorizontal: 18,
    paddingVertical: 18,
    marginBottom: 28,
  },
  infoHeroBadge: {
    alignSelf: 'flex-start',
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.4,
    color: 'rgba(255,255,255,0.75)',
    backgroundColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    marginBottom: 12,
  },
  infoHeroTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#FFFFFF',
    marginBottom: 8,
  },
  infoHeroSubtitle: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.7)',
    lineHeight: 18,
  },
  infoSection: {
    marginBottom: 30,
  },
  infoSectionTitle: {
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: -0.2,
    color: '#FFFFFF',
    marginBottom: 12,
  },
  infoBody: {
    fontSize: 16,
    fontWeight: '400',
    color: 'rgba(255,255,255,0.78)',
    lineHeight: 23,
    marginBottom: 16,
  },
  section: {
    marginTop: 28,
    marginBottom: 12,
  },
  sectionFirst: {
    marginTop: 16,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#FFFFFF',
    marginBottom: 12,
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
    flex: 2,
  },
  categoryLabelSub: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.4)',
  },
  categoryValue: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.9)',
    flex: 1,
    textAlign: 'right',
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
    marginBottom: 4,
    gap: 6,
  },
  progressLabel: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.6)',
  },
  progressValue: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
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
    backgroundColor: '#FFFFFF',
    borderRadius: 3,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  statusInline: {
    fontSize: 15,
    fontWeight: '500',
    color: 'rgba(255,255,255,0.75)',
  },
  reminderHelper: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.6)',
    marginBottom: 12,
  },
  remindersSection: {
    paddingBottom: 32,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.08)',
    flexShrink: 0,
  },
  remindersHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    width: '100%',
  },
  reminderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
  },
  reminderLabel: {
    fontSize: 15,
    marginRight: 16,
    flexShrink: 1,
    color: '#FFFFFF',
  },
});

export default PlanScreen;
