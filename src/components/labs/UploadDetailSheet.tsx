import React, { useEffect, useState } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, Radii, Spacing } from '../../constants/designTokens';
import { getUpload } from '../../services/LabResultsService';
import { useMetricsReference } from '../../hooks/useMetricsReference';
import { classifyMetric, type BiomarkerBucket } from '../../hooks/useBiomarkerClassification';
import type { UploadRow, MetricRow } from '../../types/labs';

interface Props {
  visible: boolean;
  upload: UploadRow | null;
  onClose: () => void;
  onRetry?: (id: number) => void;
}

function bucketColor(b: BiomarkerBucket): string {
  if (b === 'optimal') return Colors.GREEN;
  if (b === 'moderate') return Colors.YELLOW;
  if (b === 'attention') return Colors.RED;
  return Colors.TEXT_TERTIARY;
}

function bucketBg(b: BiomarkerBucket): string {
  if (b === 'optimal') return Colors.GREEN_BG;
  if (b === 'moderate') return Colors.YELLOW_BG;
  if (b === 'attention') return Colors.RED_BG;
  return 'transparent';
}

function bucketLabel(b: BiomarkerBucket): string | null {
  if (b === 'optimal') return 'Optimal';
  if (b === 'moderate') return 'Moderate';
  if (b === 'attention') return 'Attention';
  return null;
}

export default function UploadDetailSheet({ visible, upload, onClose, onRetry }: Props) {
  const insets = useSafeAreaInsets();
  const { reference } = useMetricsReference();
  const [detail, setDetail] = useState<UploadRow | null>(upload);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible || !upload) return;
    setDetail(upload);
    // Always fetch full upload to get metrics[] — list endpoint may omit them.
    let cancelled = false;
    setLoading(true);
    setError(null);
    (async () => {
      try {
        const data = await getUpload(upload.id);
        if (cancelled) return;
        setDetail(data.upload);
      } catch (e: any) {
        if (cancelled) return;
        setError(e?.message ?? 'Could not load details');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [visible, upload]);

  const metrics = detail?.metrics ?? [];
  const title = detail?.lab_test_name?.trim() || detail?.filename || '';

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={[styles.root, { paddingTop: insets.top + 10 }]}>
        <View style={styles.header}>
          <TouchableOpacity onPress={onClose} style={styles.iconBtn} activeOpacity={0.7}>
            <Text style={styles.backChevron}>‹</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle} numberOfLines={1}>{title}</Text>
          <View style={styles.iconBtn} />
        </View>

        <ScrollView contentContainerStyle={{ padding: Spacing.H_MARGIN, paddingBottom: 40 }}>
          {detail && (
            <View style={styles.metaBlock}>
              <MetaRow label="Status" value={labelStatus(detail.processing_status)} />
              {!!detail.test_date && <MetaRow label="Test date" value={formatDate(detail.test_date)} />}
              <MetaRow label="Uploaded" value={formatDate(detail.created_at)} />
              {!!detail.upload_type && <MetaRow label="Source" value={detail.upload_type} />}
            </View>
          )}

          {detail?.processing_status === 'failed' && (
            <View style={styles.errorCard}>
              <Text style={styles.errorText}>
                {detail.processing_error || 'Processing failed.'}
              </Text>
              {onRetry && (
                <TouchableOpacity
                  style={styles.retryBtn}
                  onPress={() => onRetry(detail.id)}
                  activeOpacity={0.8}
                >
                  <Text style={styles.retryText}>Retry</Text>
                </TouchableOpacity>
              )}
            </View>
          )}

          {loading && (
            <View style={styles.loading}>
              <ActivityIndicator color={Colors.BLUE} />
            </View>
          )}
          {!!error && <Text style={styles.errorText}>{error}</Text>}

          {metrics.length > 0 && (
            <>
              <Text style={styles.sectionTitle}>Extracted metrics ({metrics.length})</Text>
              {metrics.map(m => (
                <MetricLine
                  key={m.id}
                  metric={m}
                  reference={reference ?? []}
                />
              ))}
            </>
          )}

          {!loading && metrics.length === 0 && detail?.processing_status === 'completed' && (
            <Text style={styles.emptyText}>
              0 biomarkers extracted — are you sure this is a lab?
            </Text>
          )}
        </ScrollView>
      </View>
    </Modal>
  );
}

function MetaRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.metaRow}>
      <Text style={styles.metaLabel}>{label}</Text>
      <Text style={styles.metaValue}>{value}</Text>
    </View>
  );
}

function MetricLine({ metric, reference }: { metric: MetricRow; reference: any[] }) {
  const bucket = classifyMetric(metric, reference);
  const color = bucketColor(bucket);
  const bg = bucketBg(bucket);
  const label = bucketLabel(bucket);
  return (
    <View style={styles.metricRow}>
      <View style={{ flex: 1 }}>
        <Text style={styles.metricName}>{metric.metric_name}</Text>
        <View style={styles.metricSubRow}>
          {label && (
            <View style={[styles.bucketPill, { backgroundColor: bg }]}>
              <Text style={[styles.bucketPillText, { color }]}>{label}</Text>
            </View>
          )}
          {!!metric.reference_range && (
            <Text style={styles.metricSub}>Ref {metric.reference_range}</Text>
          )}
        </View>
      </View>
      <Text style={styles.metricValue}>
        {metric.metric_value ?? metric.value}
        {(metric.metric_unit ?? metric.unit) ? ` ${metric.metric_unit ?? metric.unit}` : ''}
      </Text>
    </View>
  );
}

function formatDate(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

function labelStatus(s: string): string {
  if (s === 'completed') return 'Completed';
  if (s === 'failed') return 'Failed';
  if (s === 'processing') return 'Processing…';
  return 'Queued';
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
  iconBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  backChevron: { color: Colors.TEXT_WHITE, fontSize: 30, lineHeight: 32, fontWeight: '300' },
  headerTitle: {
    flex: 1,
    color: Colors.TEXT_WHITE,
    fontSize: 17,
    fontWeight: '600',
    textAlign: 'center',
  },
  metaBlock: {
    borderWidth: 0.5,
    borderColor: Colors.BORDER_DEFAULT,
    borderRadius: Radii.TILE,
    backgroundColor: Colors.BG_CARD,
    padding: 14,
    marginBottom: 14,
    gap: 6,
  },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between' },
  metaLabel: { color: Colors.TEXT_SECONDARY, fontSize: 12 },
  metaValue: { color: Colors.TEXT_WHITE, fontSize: 13, fontWeight: '500' },
  errorCard: {
    borderWidth: 0.5,
    borderColor: 'rgba(248,113,113,0.4)',
    backgroundColor: Colors.RED_BG,
    borderRadius: Radii.TILE,
    padding: 14,
    marginBottom: 14,
    gap: 10,
  },
  errorText: { color: Colors.RED, fontSize: 13, lineHeight: 18 },
  retryBtn: {
    backgroundColor: Colors.BLUE,
    borderRadius: Radii.PILL,
    paddingVertical: 10,
    alignItems: 'center',
  },
  retryText: { color: '#fff', fontSize: 13, fontWeight: '700' },
  sectionTitle: {
    color: Colors.TEXT_SECONDARY,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
    marginBottom: 10,
    marginTop: 4,
  },
  loading: { paddingVertical: 20, alignItems: 'center' },
  metricRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    gap: 10,
    borderBottomWidth: 0.5,
    borderBottomColor: Colors.BORDER_SUBTLE,
  },
  dot: { width: 10, height: 10, borderRadius: 5 },
  metricName: { color: Colors.TEXT_WHITE, fontSize: 15, fontWeight: '600' },
  metricSubRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  metricSub: { color: Colors.TEXT_TERTIARY, fontSize: 11 },
  bucketPill: {
    borderRadius: Radii.PILL,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  bucketPillText: { fontSize: 11, fontWeight: '700' },
  metricValue: {
    color: Colors.TEXT_WHITE,
    fontSize: 16,
    fontWeight: '500',
    marginLeft: 10,
    fontVariant: ['tabular-nums'],
  },
  emptyText: { color: Colors.TEXT_SECONDARY, fontSize: 13, textAlign: 'center', paddingVertical: 30 },
});
