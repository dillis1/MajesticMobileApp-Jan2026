import React from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, Radii, Spacing, Typography } from '../constants/designTokens';
import { useDailyPlan } from '../hooks/useDailyPlan';
import MicroActionTileGeneric from './dailyPlan/MicroActionTileGeneric';
import MicroActionTileExercise from './dailyPlan/MicroActionTileExercise';
import MicroActionTileNutrition from './dailyPlan/MicroActionTileNutrition';
import LabsCard from './dailyPlan/LabsCard';
import FullHealthPlan from './dailyPlan/FullHealthPlan';
import type { MicroActionTile } from '../types/dailyPlan';

interface Props {
  onBack: () => void;
  tabBarHeight: number;
}

export default function DailyPlanScreen({ onBack, tabBarHeight }: Props) {
  const insets = useSafeAreaInsets();
  const { plan, planRev, loading, generating, error, canGenerate, regenerate } = useDailyPlan();

  const renderTile = (tile: MicroActionTile, index: number) => {
    const key = `${planRev}-${index}`;
    if (tile.type === 'exercise') {
      return <MicroActionTileExercise key={key} tile={tile} />;
    }
    if (tile.type === 'nutrition') {
      return <MicroActionTileNutrition key={key} tile={tile} />;
    }
    return <MicroActionTileGeneric key={key} tile={tile} />;
  };

  const regenDisabled = generating || loading || !canGenerate;

  return (
    <View style={[styles.root, { backgroundColor: Colors.BG_PRIMARY }]}>
      <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
        <TouchableOpacity onPress={onBack} style={styles.backBtn} activeOpacity={0.7}>
          <Text style={styles.backChevron}>‹</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Daily Plan</Text>
        <TouchableOpacity
          onPress={regenerate}
          style={styles.regenBtn}
          activeOpacity={0.7}
          disabled={regenDisabled}
        >
          <Text style={[styles.regenText, regenDisabled && { opacity: 0.4 }]}>
            {generating ? '…' : '↻'}
          </Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: Spacing.H_MARGIN,
          paddingTop: 10,
          paddingBottom: tabBarHeight + 20,
        }}
        showsVerticalScrollIndicator={false}
      >
        {loading && (
          <View style={styles.centerState}>
            <ActivityIndicator color={Colors.BLUE} />
            <Text style={styles.stateText}>Loading your plan…</Text>
          </View>
        )}

        {!loading && error && plan && (
          <View style={styles.errorBanner}>
            <Text style={styles.errorBannerText}>{error}</Text>
          </View>
        )}

        {!loading && error && !plan && (
          <View style={styles.centerState}>
            <Text style={styles.errorText}>{error}</Text>
            <TouchableOpacity style={styles.retryBtn} onPress={regenerate}>
              <Text style={styles.retryText}>Try again</Text>
            </TouchableOpacity>
          </View>
        )}

        {!loading && !error && !plan && (
          <View style={styles.centerState}>
            <Text style={styles.stateText}>No plan yet.</Text>
            <TouchableOpacity style={styles.retryBtn} onPress={regenerate}>
              <Text style={styles.retryText}>
                {generating ? 'Generating…' : 'Generate plan'}
              </Text>
            </TouchableOpacity>
          </View>
        )}

        {!loading && plan && (
          <>
            <Text style={styles.sectionHeading}>Three Easy Micro-Actions</Text>
            {(plan.micro_actions?.tiles ?? []).map(renderTile)}
            {plan.micro_actions?.labs && (
              <LabsCard labs={plan.micro_actions.labs} />
            )}

            <FullHealthPlan plan={plan} />
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.H_MARGIN,
    paddingBottom: 10,
    borderBottomWidth: 0.5,
    borderBottomColor: Colors.BORDER_SUBTLE,
  },
  backBtn: {
    width: 36, height: 36, alignItems: 'center', justifyContent: 'center',
    marginLeft: -8,
  },
  backChevron: {
    color: Colors.TEXT_WHITE, fontSize: 30, lineHeight: 32, fontWeight: '300',
  },
  headerTitle: {
    flex: 1,
    color: Colors.TEXT_WHITE,
    fontSize: 17,
    fontWeight: '600',
    textAlign: 'center',
  },
  regenBtn: {
    width: 36, height: 36, alignItems: 'center', justifyContent: 'center',
    marginRight: -8,
  },
  regenText: { color: Colors.BLUE, fontSize: 20, fontWeight: '500' },
  sectionHeading: {
    color: Colors.TEXT_SECONDARY,
    fontSize: Typography.FONT_SECTION,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 10,
    marginTop: 4,
  },
  placeholderCard: {
    backgroundColor: Colors.BG_CARD,
    borderWidth: 0.5,
    borderColor: Colors.BORDER_DEFAULT,
    borderRadius: Radii.TILE,
    padding: 16,
    marginBottom: 12,
  },
  placeholderLabel: {
    color: Colors.TEXT_WHITE, fontSize: Typography.FONT_ITEM_TITLE, fontWeight: '600',
    marginBottom: 6,
  },
  placeholderBody: {
    color: Colors.TEXT_PRIMARY, fontSize: 13, lineHeight: 18,
  },
  placeholderDriver: {
    color: Colors.TEXT_SECONDARY, fontSize: 12, marginTop: 6, fontStyle: 'italic',
  },
  centerState: {
    alignItems: 'center', justifyContent: 'center', paddingVertical: 60, gap: 12,
  },
  stateText: { color: Colors.TEXT_SECONDARY, fontSize: 14 },
  errorText: { color: '#f87171', fontSize: 14, textAlign: 'center' },
  errorBanner: {
    backgroundColor: '#2a0e0e',
    borderWidth: 0.5,
    borderColor: '#3a1a1a',
    borderRadius: Radii.TILE,
    padding: 12,
    marginBottom: 12,
  },
  errorBannerText: { color: '#f87171', fontSize: 13 },
  retryBtn: {
    backgroundColor: '#0e1f3a',
    borderWidth: 0.5,
    borderColor: Colors.BORDER_BLUE,
    borderRadius: Radii.PILL,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  retryText: { color: Colors.BLUE, fontSize: 13, fontWeight: '600' },
});
