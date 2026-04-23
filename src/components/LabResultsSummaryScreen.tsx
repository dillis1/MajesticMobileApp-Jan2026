import React, { useCallback, useMemo, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  StyleSheet,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, Radii, Spacing } from '../constants/designTokens';
import { useLabUploads } from '../hooks/useLabUploads';
import { useBiomarkerClassification } from '../hooks/useBiomarkerClassification';
import { usePendingSuggestions } from '../hooks/usePendingSuggestions';
import { usePendingLabUpload } from '../hooks/usePendingLabUpload';
import BiomarkerSummaryBar from './labs/BiomarkerSummaryBar';
import ContributingTestsCard from './labs/ContributingTestsCard';
import UploadTestCta from './labs/UploadTestCta';
import PendingReviewBanner from './labs/PendingReviewBanner';
import UploadDetailSheet from './labs/UploadDetailSheet';
import type { UploadRow } from '../types/labs';

interface Props {
  onBack: () => void;
  onOpenUpload: () => void;
  onOpenReview: () => void;
  tabBarHeight: number;
}

function formatDate(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

export default function LabResultsSummaryScreen({
  onBack,
  onOpenUpload,
  onOpenReview,
  tabBarHeight,
}: Props) {
  const insets = useSafeAreaInsets();
  const {
    uploads,
    loading: uploadsLoading,
    error: uploadsError,
    refresh: refreshUploads,
  } = useLabUploads();
  const {
    classification,
    loading: classLoading,
    refresh: refreshClass,
  } = useBiomarkerClassification();
  const {
    count: pendingCount,
    refreshCount: refreshPending,
  } = usePendingSuggestions();

  const pending = usePendingLabUpload({
    onTerminal: () => {
      refreshUploads();
      refreshClass();
      refreshPending();
    },
  });

  const [refreshing, setRefreshing] = useState(false);
  const [activeUpload, setActiveUpload] = useState<UploadRow | null>(null);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([
      Promise.resolve(refreshUploads()),
      Promise.resolve(refreshClass()),
      Promise.resolve(refreshPending()),
    ]);
    setRefreshing(false);
  }, [refreshUploads, refreshClass, refreshPending]);

  const latestCompleted = useMemo<UploadRow | null>(() => {
    if (!uploads) return null;
    return uploads.find(u => u.processing_status === 'completed') ?? null;
  }, [uploads]);

  const recentUploads = useMemo(() => (uploads ?? []).slice(0, 5), [uploads]);

  const handleRowPress = (u: UploadRow) => {
    if (u.processing_status === 'failed') {
      Alert.alert(
        'Retry upload?',
        u.processing_error || 'This upload failed to process.',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Retry',
            onPress: () => {
              pending.retry(u.id).catch(e => {
                Alert.alert('Retry failed', e?.message ?? 'Please try again.');
              });
            },
          },
          {
            text: 'Details',
            onPress: () => setActiveUpload(u),
          },
        ],
      );
      return;
    }
    setActiveUpload(u);
  };

  const renderSummary = () => {
    if (classLoading && !classification) {
      return (
        <View style={styles.summaryLoading}>
          <ActivityIndicator color={Colors.BLUE} />
        </View>
      );
    }
    if (!classification || classification.total === 0) {
      return (
        <Text style={styles.emptyText}>
          Upload a lab test to see your biomarker summary.
        </Text>
      );
    }
    return (
      <>
        <BiomarkerSummaryBar
          optimal={classification.optimal}
          moderate={classification.moderate}
          attention={classification.attention}
          unclassified={classification.unclassified}
        />
        {latestCompleted && (
          <View style={styles.latestRow}>
            <Text style={styles.latestLabel}>Latest</Text>
            <Text style={styles.latestValue} numberOfLines={1}>
              {latestCompleted.lab_test_name?.trim() || latestCompleted.filename}
              {latestCompleted.test_date
                ? ` • ${formatDate(latestCompleted.test_date)}`
                : ''}
            </Text>
          </View>
        )}
      </>
    );
  };

  const renderPendingUploadBanner = () => {
    if (!pending.uploadId) return null;
    const status = pending.status ?? 'pending';
    if (status === 'completed') return null;
    return (
      <View style={styles.pendingCard}>
        <View style={{ flex: 1 }}>
          <Text style={styles.pendingTitle}>
            {status === 'failed'
              ? 'Last upload failed'
              : 'Processing your lab…'}
          </Text>
          <Text style={styles.pendingSub}>
            {status === 'failed'
              ? pending.error || 'Tap retry to try again.'
              : 'Hang tight — this usually takes under a minute.'}
          </Text>
          {status !== 'failed' && (
            <ActivityIndicator color={Colors.BLUE} style={{ alignSelf: 'flex-start' }} />
          )}
        </View>
        {status === 'failed' && (
          <TouchableOpacity
            style={styles.retryBtn}
            onPress={() => {
              if (pending.uploadId) {
                pending.retry(pending.uploadId).catch(e =>
                  Alert.alert('Retry failed', e?.message ?? 'Please try again.'),
                );
              }
            }}
            activeOpacity={0.8}
          >
            <Text style={styles.retryText}>Retry</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  };

  return (
    <View style={styles.root}>
      <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
        <TouchableOpacity onPress={onBack} style={styles.backBtn} activeOpacity={0.7}>
          <Text style={styles.backChevron}>‹</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Lab Results</Text>
        <View style={styles.backBtn} />
      </View>

      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: Spacing.H_MARGIN,
          paddingTop: 14,
          paddingBottom: tabBarHeight + 20,
        }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={Colors.TEXT_SECONDARY}
          />
        }
        showsVerticalScrollIndicator={false}
      >
        {renderPendingUploadBanner()}

        {!!pendingCount && pendingCount > 0 && (
          <PendingReviewBanner count={pendingCount} onPress={onOpenReview} />
        )}

        <View style={styles.summaryCard}>
          <Text style={styles.cardTitle}>LABS SUMMARY</Text>
          {renderSummary()}
        </View>

        {uploadsError && (
          <View style={styles.errorCard}>
            <Text style={styles.errorText}>{uploadsError}</Text>
            <TouchableOpacity onPress={refreshUploads} activeOpacity={0.8}>
              <Text style={styles.errorRetry}>Try again</Text>
            </TouchableOpacity>
          </View>
        )}

        {uploadsLoading && !uploads && (
          <View style={styles.inlineLoading}>
            <ActivityIndicator color={Colors.BLUE} />
          </View>
        )}

        {uploads && uploads.length > 0 && (
          <ContributingTestsCard uploads={recentUploads} onRowPress={handleRowPress} />
        )}

        <UploadTestCta onPress={onOpenUpload} disabled={!!pending.activePolling} disabledHint={pending.activePolling ? 'Wait for the current upload to finish.' : undefined} />
      </ScrollView>

      <UploadDetailSheet
        visible={!!activeUpload}
        upload={activeUpload}
        onClose={() => setActiveUpload(null)}
        onRetry={id => {
          setActiveUpload(null);
          pending.retry(id).catch(e =>
            Alert.alert('Retry failed', e?.message ?? 'Please try again.'),
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.BG_PRIMARY },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.H_MARGIN,
    paddingBottom: 10,
    borderBottomWidth: 0.5,
    borderBottomColor: Colors.BORDER_SUBTLE,
  },
  backBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  backChevron: {
    color: Colors.TEXT_WHITE,
    fontSize: 30,
    lineHeight: 32,
    fontWeight: '300',
  },
  headerTitle: {
    flex: 1,
    color: Colors.TEXT_WHITE,
    fontSize: 17,
    fontWeight: '600',
    textAlign: 'center',
  },
  summaryCard: {
    borderWidth: 0.5,
    borderColor: Colors.BORDER_DEFAULT,
    borderRadius: Radii.TILE,
    backgroundColor: Colors.BG_CARD,
    padding: 14,
    marginBottom: 14,
    gap: 14,
  },
  cardTitle: {
    color: Colors.TEXT_SECONDARY,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  summaryLoading: { paddingVertical: 18, alignItems: 'center' },
  emptyText: {
    color: Colors.TEXT_SECONDARY,
    fontSize: 13,
    paddingVertical: 10,
  },
  latestRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderTopWidth: 0.5,
    borderTopColor: Colors.BORDER_SUBTLE,
    paddingTop: 10,
  },
  latestLabel: {
    color: Colors.TEXT_TERTIARY,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  latestValue: {
    flex: 1,
    color: Colors.TEXT_WHITE,
    fontSize: 13,
    fontWeight: '500',
  },
  pendingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 0.5,
    borderColor: Colors.BORDER_DEFAULT,
    borderRadius: Radii.TILE,
    backgroundColor: Colors.BG_CARD,
    padding: 14,
    marginBottom: 14,
  },
  pendingTitle: { color: Colors.TEXT_WHITE, fontSize: 14, fontWeight: '700' },
  pendingSub: { color: Colors.TEXT_SECONDARY, fontSize: 12, marginTop: 2, marginBottom: 8 },
  retryBtn: {
    backgroundColor: Colors.BLUE,
    borderRadius: Radii.PILL,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  retryText: { color: '#fff', fontSize: 13, fontWeight: '700' },
  errorCard: {
    borderWidth: 0.5,
    borderColor: 'rgba(248,113,113,0.4)',
    backgroundColor: Colors.RED_BG,
    borderRadius: Radii.TILE,
    padding: 14,
    marginBottom: 14,
    gap: 8,
  },
  errorText: { color: Colors.RED, fontSize: 13 },
  errorRetry: { color: Colors.BLUE, fontSize: 13, fontWeight: '700' },
  inlineLoading: { paddingVertical: 24, alignItems: 'center' },
});
