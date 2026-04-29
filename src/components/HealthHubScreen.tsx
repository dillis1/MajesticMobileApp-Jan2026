import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Modal,
  StyleSheet,
  Pressable,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { Colors, Radii, Spacing, Typography } from '../constants/designTokens';
import { preloadHealthTabData } from '../services/HealthTabPreloader';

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
  subtitle: string;
  featured?: boolean;
  modalTitle?: string;
  modalSubtitle?: string;
}

const ROWS: RowConfig[] = [
  {
    id: 'healthPlan',
    icon: '📋',
    iconBg: '#141428',
    title: 'Health Plan & Micro-Actions',
    subtitle: 'Your daily priorities',
  },
  {
    id: 'topRisks',
    icon: '⚠️',
    iconBg: '#1a1030',
    title: 'Top Risks & Tests',
    subtitle: 'Your biggest risks, based on your data',
    featured: true,
    modalTitle: 'Unlock Top Risks & Tests',
    modalSubtitle: 'Sign in to see your personalized risk assessment and recommended tests.',
  },
  {
    id: 'symptoms',
    icon: '📈',
    iconBg: '#141428',
    title: 'Symptoms & Trends',
    subtitle: 'Track how you feel over time',
    modalTitle: 'Unlock Symptoms & Trends',
    modalSubtitle: 'Sign in to log symptoms and see patterns over time.',
  },
  {
    id: 'bodySystems',
    icon: '🫀',
    iconBg: '#0e2010',
    title: 'Body Systems',
    subtitle: 'Cardiovascular, metabolic, and more',
    modalTitle: 'Unlock Body Systems',
    modalSubtitle: 'Sign in to explore your cardiovascular, metabolic, and other body system scores.',
  },
  {
    id: 'functional',
    icon: '⚡',
    iconBg: '#1a1008',
    title: 'Functional Health Areas',
    subtitle: 'Energy, sleep, cognition, recovery',
    modalTitle: 'Unlock Functional Health Areas',
    modalSubtitle: 'Sign in to see your energy, sleep quality, cognition, and recovery scores.',
  },
  {
    id: 'profile',
    icon: '👤',
    iconBg: '#0a1e14',
    title: 'Health Profile',
    subtitle: 'Your baseline and history',
    modalTitle: 'Unlock Health Profile',
    modalSubtitle: 'Sign in to build your personal health baseline and track changes over time.',
  },
  {
    id: 'labResults',
    icon: '🧪',
    iconBg: '#1a1200',
    title: 'Add Lab Results',
    subtitle: 'Import or enter your test results',
    modalTitle: 'Add Lab Results',
    modalSubtitle: 'Sign in to import or manually enter your lab results for deeper insights.',
  },
];

function GoogleLogo() {
  return (
    <Svg width={18} height={18} viewBox="0 0 18 18">
      <Path d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844c-.209 1.125-.843 2.078-1.796 2.717v2.258h2.908c1.702-1.567 2.684-3.875 2.684-6.615z" fill="#4285F4" />
      <Path d="M9 18c2.43 0 4.467-.806 5.956-2.184l-2.908-2.258c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18z" fill="#34A853" />
      <Path d="M3.964 10.707A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.707V4.961H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.039l3.007-2.332z" fill="#FBBC05" />
      <Path d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.961L3.964 6.293C4.672 4.166 6.656 3.58 9 3.58z" fill="#EA4335" />
    </Svg>
  );
}

export default function HealthHubScreen({ onSwitchToHome, onOpenDailyPlan, onOpenTopRisks, onOpenSymptoms, onOpenFunctionalHealth, onOpenBodySystems, onOpenHealthProfile, onOpenLabResults, tabBarHeight }: Props) {
  const insets = useSafeAreaInsets();
  const [modalRow, setModalRow] = useState<RowConfig | null>(null);

  // Warm Category B caches so sub-screens render instantly.
  // preloadHealthTabData() has a 5-min cooldown — safe to call on every mount.
  useEffect(() => {
    preloadHealthTabData().catch(() => {});
  }, []);

  const handleRowPress = (row: RowConfig) => {
    if (row.id === 'healthPlan') {
      onOpenDailyPlan();
    } else if (row.id === 'topRisks') {
      onOpenTopRisks();
    } else if (row.id === 'symptoms') {
      onOpenSymptoms();
    } else if (row.id === 'functional') {
      onOpenFunctionalHealth();
    } else if (row.id === 'bodySystems') {
      onOpenBodySystems();
    } else if (row.id === 'profile') {
      onOpenHealthProfile();
    } else if (row.id === 'labResults') {
      onOpenLabResults();
    } else {
      setModalRow(row);
    }
  };

  return (
    <View style={[styles.root, { backgroundColor: Colors.BG_PRIMARY }]}>
      <ScrollView
        contentContainerStyle={{ paddingTop: insets.top + 10, paddingBottom: tabBarHeight }}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.listCard}>
          {ROWS.map((row, index) => {
            const isLast = index === ROWS.length - 1;
            return (
              <TouchableOpacity
                key={row.id}
                activeOpacity={0.75}
                onPress={() => handleRowPress(row)}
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
                </View>
                {row.featured && (
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>Start here</Text>
                  </View>
                )}
                <Text style={styles.chevron}>›</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </ScrollView>

      <Modal
        visible={modalRow !== null}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setModalRow(null)}
      >
        <Pressable style={styles.overlay} onPress={() => setModalRow(null)}>
          <Pressable style={styles.modalCard} onPress={() => {}}>
            <TouchableOpacity style={styles.closeBtn} onPress={() => setModalRow(null)}>
              <Text style={styles.closeBtnText}>✕</Text>
            </TouchableOpacity>
            <Text style={styles.modalTitle}>{modalRow?.modalTitle}</Text>
            <Text style={styles.modalSubtitle}>{modalRow?.modalSubtitle}</Text>
            <TouchableOpacity style={styles.googleBtn} activeOpacity={0.85}>
              <GoogleLogo />
              <Text style={styles.googleBtnText}>Continue with Google</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setModalRow(null)} style={styles.notNowBtn}>
              <Text style={styles.notNowText}>Not now</Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>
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
  badge: {
    backgroundColor: '#0e1f3a',
    borderWidth: 0.5,
    borderColor: Colors.BORDER_BLUE,
    borderRadius: Radii.PILL,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  badgeText: { color: Colors.BLUE, fontSize: Typography.FONT_CAT, fontWeight: '600' },
  chevron: { color: Colors.TEXT_TERTIARY, fontSize: 22, lineHeight: 24 },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center', padding: 24 },
  modalCard: { width: '100%', backgroundColor: '#1a1a2e', borderWidth: 0.5, borderColor: '#3a3a5a', borderRadius: 20, padding: 24 },
  closeBtn: { position: 'absolute', top: 16, right: 16, width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
  closeBtnText: { color: Colors.TEXT_SECONDARY, fontSize: 16 },
  modalTitle: { fontSize: 18, fontWeight: '700', color: Colors.TEXT_WHITE, marginBottom: 8, marginRight: 28 },
  modalSubtitle: { fontSize: 14, color: Colors.TEXT_SECONDARY, marginBottom: 24, lineHeight: 20 },
  googleBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, backgroundColor: '#fff', borderRadius: 10, paddingVertical: 13, paddingHorizontal: 20, marginBottom: 16 },
  googleBtnText: { color: '#111', fontSize: 15, fontWeight: '600' },
  notNowBtn: { alignItems: 'center', paddingVertical: 8 },
  notNowText: { color: Colors.TEXT_SECONDARY, fontSize: 14 },
});
