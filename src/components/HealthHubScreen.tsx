import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, Radii, Spacing, Typography } from '../constants/designTokens';
import { useAuth } from '../hooks/useAuth';
import { useHealthHubCompletion } from '../hooks/useHealthHubCompletion';
import LoginScreen from './LoginScreen';
import LockedOutputBottomSheet from './LockedOutputBottomSheet';

interface Props {
  onSwitchToHome: () => void;
  onOpenDailyPlan: () => void;
  onOpenTopRisks: () => void;
  onOpenSymptoms: () => void;
  onOpenFunctionalHealth: () => void;
  onOpenBodySystems: () => void;
  onOpenHealthProfile: () => void;
  onOpenLabResults: () => void;
  tabBarHeight: number;
}

interface RowConfig {
  id: string;
  icon: string;
  iconBg: string;
  title: string;
  subtitle?: string;
  featured?: boolean;
}

const ROWS: RowConfig[] = [
  {
    id: 'topRisks',
    icon: '⚠️',
    iconBg: '#1a1030',
    title: 'Top Risks & Tests',
    featured: true,
  },
  {
    id: 'profile',
    icon: '👤',
    iconBg: '#0a1e14',
    title: 'Health Profile',
    subtitle: 'Your baseline and history',
  },
  {
    id: 'symptoms',
    icon: '📈',
    iconBg: '#141428',
    title: 'Symptoms & Trends',
    subtitle: 'Track how you feel over time',
  },
  {
    id: 'labResults',
    icon: '🧪',
    iconBg: '#1a1200',
    title: 'Add Lab Results',
    subtitle: 'Import or enter your test results',
  },
  {
    id: 'healthPlan',
    icon: '📋',
    iconBg: '#141428',
    title: 'Health Plan & Micro-Actions',
    subtitle: 'Your daily priorities',
  },
  {
    id: 'bodySystems',
    icon: '🫀',
    iconBg: '#0e2010',
    title: 'Body Systems',
    subtitle: 'Cardiovascular, metabolic, and more',
  },
  {
    id: 'functional',
    icon: '⚡',
    iconBg: '#1a1008',
    title: 'Functional Health Areas',
    subtitle: 'Energy, sleep, cognition, recovery',
  },
];

const OUTPUT_IDS = new Set(['healthPlan', 'bodySystems', 'functional']);

type RowState = 'loggedOut' | 'todo' | 'done' | 'ready' | 'locked' | 'loading';

function computeRowState(
  id: string,
  authLoading: boolean,
  isLoggedIn: boolean,
  c: { loading: boolean; topRisksComplete: boolean; healthProfileComplete: boolean; symptomsSignaled: boolean; hasLab: boolean; minimumContextMet: boolean },
): RowState {
  if (authLoading || (!isLoggedIn && c.loading)) return 'loading';
  if (!isLoggedIn) return 'loggedOut';
  if (c.loading) return 'loading';
  if (OUTPUT_IDS.has(id)) return c.minimumContextMet ? 'ready' : 'locked';
  const complete: Record<string, boolean> = {
    topRisks: c.topRisksComplete,
    profile: c.healthProfileComplete,
    symptoms: c.symptomsSignaled,
    labResults: c.hasLab,
  };
  return complete[id] ? 'done' : 'todo';
}

function getRowLabel(id: string, state: RowState): string {
  switch (state) {
    case 'loggedOut': return '';
    case 'loading': return '—';
    case 'done': return 'View';
    case 'ready': return 'Open';
    case 'locked': return 'Complete setup 🔒';
    case 'todo':
      if (id === 'topRisks') return 'Start here';
      if (id === 'profile') return 'Continue';
      return 'Add';
  }
}

export default function HealthHubScreen({
  onOpenDailyPlan,
  onOpenTopRisks,
  onOpenSymptoms,
  onOpenFunctionalHealth,
  onOpenBodySystems,
  onOpenHealthProfile,
  onOpenLabResults,
  tabBarHeight,
}: Props) {
  const insets = useSafeAreaInsets();
  const auth = useAuth();
  const completion = useHealthHubCompletion();

  const [pendingRowId, setPendingRowId] = useState<string | null>(null);
  const [showLogin, setShowLogin] = useState(false);
  const [showLockedSheet, setShowLockedSheet] = useState(false);

  function navigate(id: string) {
    if (id === 'healthPlan') onOpenDailyPlan();
    else if (id === 'topRisks') onOpenTopRisks();
    else if (id === 'symptoms') onOpenSymptoms();
    else if (id === 'functional') onOpenFunctionalHealth();
    else if (id === 'bodySystems') onOpenBodySystems();
    else if (id === 'profile') onOpenHealthProfile();
    else if (id === 'labResults') onOpenLabResults();
  }

  function navigateToNextMissingInput() {
    if (!completion.topRisksComplete) { onOpenTopRisks(); return; }
    if (!completion.healthProfileComplete) { onOpenHealthProfile(); return; }
    onOpenSymptoms();
  }

  function handleRowPress(id: string, state: RowState) {
    if (state === 'loading') return;
    if (state === 'loggedOut') {
      setPendingRowId(id);
      setShowLogin(true);
    } else if (state === 'locked') {
      setShowLockedSheet(true);
    } else {
      navigate(id);
    }
  }

  async function handleLoginSuccess() {
    setShowLogin(false);
    if (!pendingRowId) {
      await completion.refresh();
      return;
    }
    if (!OUTPUT_IDS.has(pendingRowId)) {
      navigate(pendingRowId);
      completion.refresh();
    } else {
      await completion.refresh();
      navigateToNextMissingInput();
    }
    setPendingRowId(null);
  }

  return (
    <View style={[styles.root, { backgroundColor: Colors.BG_PRIMARY }]}>
      <ScrollView
        contentContainerStyle={{ paddingTop: insets.top + 10, paddingBottom: tabBarHeight }}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.listCard}>
          {ROWS.map((row, index) => {
            const state = computeRowState(row.id, auth.loading, auth.isLoggedIn, completion);
            const label = getRowLabel(row.id, state);
            const isLast = index === ROWS.length - 1;
            const isLoading = state === 'loading';
            const topRisksTodo = row.id === 'topRisks' && state === 'todo';
            const subtitle =
              topRisksTodo
                ? 'Run this to unlock your health plan.'
                : row.subtitle;

            return (
              <TouchableOpacity
                key={row.id}
                activeOpacity={0.75}
                onPress={() => handleRowPress(row.id, state)}
                disabled={isLoading}
                style={[
                  styles.row,
                  row.featured && styles.rowFeatured,
                  !isLast && styles.rowBorder,
                ]}
              >
                <View style={[styles.iconBox, { backgroundColor: row.iconBg }]}>
                  <Text style={styles.iconEmoji}>{row.icon}</Text>
                </View>
                <View style={styles.rowText}>
                  <Text style={[styles.rowTitle, row.featured && styles.rowTitleFeatured]}>
                    {row.title}
                  </Text>
                  {subtitle ? (
                    <Text style={[styles.rowSubtitle, row.featured && styles.rowSubtitleFeatured]}>
                      {subtitle}
                    </Text>
                  ) : null}
                </View>
                {state === 'todo' && row.id === 'topRisks' ? (
                  <View style={styles.startHereBtn}>
                    <Text style={styles.startHereBtnText}>{label}</Text>
                  </View>
                ) : label ? (
                  <Text style={[
                    styles.rowLabel,
                    isLoading && styles.rowLabelMuted,
                    state === 'locked' && styles.rowLabelLocked,
                  ]}>{label}</Text>
                ) : null}
              </TouchableOpacity>
            );
          })}
        </View>
      </ScrollView>

      <LoginScreen
        visible={showLogin}
        onClose={() => { setShowLogin(false); setPendingRowId(null); auth.setError(null); }}
        onSuccess={handleLoginSuccess}
        login={auth.login}
        signupAndLogin={auth.signupAndLogin}
        loginWithGoogle={auth.loginWithGoogle}
        submitting={auth.submitting}
        error={auth.error}
        setError={auth.setError}
      />

      <LockedOutputBottomSheet
        visible={showLockedSheet}
        onClose={() => setShowLockedSheet(false)}
        completion={completion}
        onGoToTopRisks={() => { setShowLockedSheet(false); onOpenTopRisks(); }}
        onGoToProfile={() => { setShowLockedSheet(false); onOpenHealthProfile(); }}
        onGoToSymptoms={() => { setShowLockedSheet(false); onOpenSymptoms(); }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  listCard: {
    marginHorizontal: Spacing.H_MARGIN,
    backgroundColor: Colors.BG_CARD,
    borderWidth: 0.5,
    borderColor: Colors.BORDER_DEFAULT,
    borderRadius: Radii.TILE,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.ROW_PADDING_V,
    paddingHorizontal: Spacing.ROW_PADDING_H,
    gap: 12,
  },
  rowFeatured: { backgroundColor: Colors.BG_FEATURED },
  rowBorder: { borderBottomWidth: 0.5, borderBottomColor: Colors.BORDER_SUBTLE },
  iconBox: { width: 36, height: 36, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  iconEmoji: { fontSize: 18 },
  rowText: { flex: 1 },
  rowTitle: { fontSize: Typography.FONT_ITEM_TITLE, color: Colors.TEXT_PRIMARY, fontWeight: '500' },
  rowTitleFeatured: { color: Colors.TEXT_WHITE },
  rowSubtitle: { fontSize: Typography.FONT_ITEM_DESC, color: Colors.TEXT_SECONDARY, marginTop: 2 },
  rowSubtitleFeatured: { color: Colors.TEXT_FEATURED_SUB },
  startHereBtn: {
    backgroundColor: Colors.BLUE,
    borderRadius: Radii.PILL,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  startHereBtnText: { color: '#fff', fontSize: 13, fontWeight: '600' },
  rowLabel: { color: Colors.BLUE, fontSize: 13, fontWeight: '500' },
  rowLabelMuted: { color: Colors.TEXT_TERTIARY },
  rowLabelLocked: { color: Colors.TEXT_SECONDARY },
});
