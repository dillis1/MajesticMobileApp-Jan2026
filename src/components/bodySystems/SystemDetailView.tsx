import React, { useMemo, useState } from 'react';
import StaleBanner from './StaleBanner';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, Radii, Spacing } from '../../constants/designTokens';
import StatusChip from '../functionalHealth/StatusChip';
import MicroRangeBar, {
  parseReferenceRange,
  formatTestDate,
} from '../functionalHealth/MicroRangeBar';
import { useSystemDetail } from '../../hooks/useSystemDetail';
import {
  colorToStatus,
  SystemMetric,
  CustomMetric,
  AdditionalInsights,
  AIInsights,
  InsightRecommendation,
  OutOfRangeMetric,
  SystemSymptom,
  TrendMetric,
} from '../../types/bodySystems';
import { formatInsightsText, unwrapInsightsContent } from './insightsFormatter';
import Sparkline from './Sparkline';
import SummaryView from './SummaryView';

interface Props {
  systemId: number;
  systemName: string;
  initialColor: string;
  initialImagingCount: number;
  initialTotalMetrics: number;
  onBack: () => void;
  onNotFound: () => void;
  onOpenUpload: () => void;
  tabBarHeight: number;
}

export default function SystemDetailView({
  systemId,
  systemName,
  initialColor,
  initialImagingCount,
  initialTotalMetrics,
  onBack,
  onNotFound,
  onOpenUpload,
  tabBarHeight,
}: Props) {
  const insets = useSafeAreaInsets();
  const [activeTab, setActiveTab] = useState<'summary' | 'detailed'>('summary');

  const {
    detail,
    detailLoading,
    detailError,
    detailErrorStatus,
    symptoms,
    symptomsInsight,
    symptomSummaryBullets,
    symptomsLoading,
    symptomsError,
    context,
    contextSummaryView,
    contextLoading,
    contextError,
    trends,
    trendsLoading,
    trendsError,
    reload,
    generating,
    generateError,
    generate,
    refreshingInsights,
    refreshInsightsError,
    refreshInsights,
    pageStaleStatus,
    refreshingAll,
    refreshAllError,
    refreshAll,
  } = useSystemDetail(systemId);

  // 404 bounce — useEffect keeps the hook call order stable.
  React.useEffect(() => {
    if (detailErrorStatus === 404) onNotFound();
  }, [detailErrorStatus, onNotFound]);

  const status = colorToStatus(detail?.color ?? initialColor);
  const totalMetrics = detail
    ? detail.keyMetrics.length + detail.nonKeyMetrics.length
    : initialTotalMetrics;
  const hasData = status !== 'No Data' && totalMetrics > 0;
  const is401 = detailErrorStatus === 401;

  const renderHeader = () => (
    <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
      <TouchableOpacity onPress={onBack} style={styles.iconBtn} activeOpacity={0.7}>
        <Text style={styles.backChevron}>‹</Text>
      </TouchableOpacity>
      <Text style={styles.headerTitle} numberOfLines={1}>{systemName}</Text>
      <View style={styles.iconBtn} />
    </View>
  );

  if (detailLoading && !detail) {
    return (
      <View style={[styles.root, { backgroundColor: Colors.BG_PRIMARY }]}>
        {renderHeader()}
        <View style={styles.centerState}>
          <ActivityIndicator color={Colors.BLUE} />
        </View>
      </View>
    );
  }

  if (detailError && !detail) {
    return (
      <View style={[styles.root, { backgroundColor: Colors.BG_PRIMARY }]}>
        {renderHeader()}
        <View style={styles.centerState}>
          <Text style={styles.errorText}>
            {is401 ? 'Please sign in again to view this system.' : detailError}
          </Text>
          {!is401 && (
            <TouchableOpacity style={styles.retryBtn} onPress={reload}>
              <Text style={styles.retryText}>Try again</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    );
  }

  if (!detail) return null;

  const { keyMetrics, nonKeyMetrics, customMetrics, insights, additionalInsights } = detail;

  return (
    <View style={[styles.root, { backgroundColor: Colors.BG_PRIMARY }]}>
      {renderHeader()}

      {/* Pill toggle — sticky between header and scroll area */}
      <View style={styles.pillRow}>
        <TouchableOpacity
          style={[styles.pill, activeTab === 'summary' && styles.pillActive]}
          onPress={() => setActiveTab('summary')}
          activeOpacity={0.7}
        >
          <Text style={[styles.pillText, activeTab === 'summary' && styles.pillTextActive]}>
            Summary
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.pill, activeTab === 'detailed' && styles.pillActive]}
          onPress={() => setActiveTab('detailed')}
          activeOpacity={0.7}
        >
          <Text style={[styles.pillText, activeTab === 'detailed' && styles.pillTextActive]}>
            Detailed
          </Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: Spacing.H_MARGIN,
          paddingTop: 14,
          paddingBottom: tabBarHeight + 20,
        }}
        showsVerticalScrollIndicator={false}
      >
        {activeTab === 'summary' ? (
          <SummaryView
            detail={detail}
            hasSystemMetrics={totalMetrics > 0}
            contextSummaryView={contextSummaryView}
            symptoms={symptoms}
            symptomsInsight={symptomsInsight}
            symptomSummaryBullets={symptomSummaryBullets}
            onOpenUpload={onOpenUpload}
            onRefreshInsights={refreshInsights}
            refreshingInsights={refreshingInsights}
            refreshInsightsError={refreshInsightsError}
            pageStaleStatus={pageStaleStatus}
            onRefreshAll={refreshAll}
            refreshingAll={refreshingAll}
            refreshAllError={refreshAllError}
          />
        ) : (
          <>
            {pageStaleStatus && pageStaleStatus !== 'fresh' && (
              <StaleBanner
                status={pageStaleStatus}
                onRefresh={refreshAll}
                refreshing={refreshingAll}
                error={refreshAllError}
              />
            )}
            <View style={styles.titleRow}>
              <Text style={styles.systemTitle}>{detail.system.name}</Text>
              <StatusChip status={status} size="md" withIcon />
            </View>
            <Text style={styles.description}>{detail.system.description}</Text>

            {insights && <AIInsightsCard insights={insights as AIInsights} />}

            <RelatedSymptomsCard
              symptoms={symptoms}
              insight={symptomsInsight}
              loading={symptomsLoading}
              error={symptomsError}
            />

            <SystemContextCard
              systemName={detail.system.name}
              content={context}
              loading={contextLoading}
              error={contextError}
            />

            <TrendsCard
              trends={trends}
              loading={trendsLoading}
              error={trendsError}
            />

            {keyMetrics.length > 0 && (
              <MetricsSection
                label="KEY METRICS"
                metrics={keyMetrics}
                defaultOpen
              />
            )}

            {nonKeyMetrics.length > 0 && (
              <MetricsSection
                label={`OTHER METRICS (${nonKeyMetrics.length})`}
                metrics={nonKeyMetrics}
                defaultOpen={false}
              />
            )}

            {customMetrics.length > 0 && (
              <CustomMetricsSection metrics={customMetrics} />
            )}

            <AdditionalInsightsCard
              additional={additionalInsights}
              systemName={detail.system.name}
              generating={generating}
              generateError={generateError}
              onGenerate={generate}
              disabledReason={
                status === 'No Data' || totalMetrics === 0
                  ? 'Add lab results before generating insights.'
                  : null
              }
            />

            {initialImagingCount > 0 && (
              <View style={styles.imagingFooter}>
                <Text style={styles.imagingFooterText}>
                  {initialImagingCount} imaging stud{initialImagingCount === 1 ? 'y' : 'ies'} on file
                </Text>
              </View>
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}

/* ---------- sub-cards ---------- */

function AIInsightsCard({ insights }: { insights: AIInsights }) {
  const status = insights.system_status || insights.overall_status;
  const summary =
    typeof insights.summary_insight === 'string' && insights.summary_insight.trim()
      ? insights.summary_insight.trim()
      : Array.isArray(insights.key_findings)
        ? insights.key_findings.filter(x => typeof x === 'string').join('. ')
        : '';
  const oor: OutOfRangeMetric[] = Array.isArray(insights.out_of_range_metrics)
    ? (insights.out_of_range_metrics as OutOfRangeMetric[])
    : [];
  const recs: InsightRecommendation[] = Array.isArray(insights.recommendations)
    ? (insights.recommendations.slice(0, 5) as InsightRecommendation[])
    : [];

  if (!status && !summary && oor.length === 0 && recs.length === 0) return null;

  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <Text style={styles.cardLabel}>✨ AI INSIGHTS</Text>
        {status && (
          <View style={styles.statusPill}>
            <Text style={styles.statusPillText}>{status}</Text>
          </View>
        )}
      </View>

      {summary && (
        <Text style={[styles.summaryText, { marginTop: 8 }]}>{summary}</Text>
      )}

      {oor.length > 0 && (
        <View style={{ marginTop: 14 }}>
          <Text style={styles.subLabel}>METRICS NEEDING ATTENTION</Text>
          {oor.map((m, i) => (
            <View key={`${m.metric_name}-${i}`} style={styles.oorBlock}>
              <Text style={styles.oorName}>{m.metric_name}</Text>
              {m.value_and_range && <Text style={styles.oorMeta}>{m.value_and_range}</Text>}
              {m.implication && <Text style={styles.oorBody}>{m.implication}</Text>}
              {m.definition && <Text style={styles.oorMuted}>{m.definition}</Text>}
              {m.recommendations && <Text style={styles.oorRec}>→ {m.recommendations}</Text>}
            </View>
          ))}
        </View>
      )}

      {recs.length > 0 && (
        <View style={{ marginTop: 14 }}>
          <Text style={styles.subLabel}>RECOMMENDATIONS</Text>
          {recs.map((r, i) => {
            const action = typeof r === 'string' ? r : r.action;
            const rationale = typeof r === 'string' ? null : r.rationale;
            return (
              <View key={i} style={styles.driverRow}>
                <Text style={styles.driverBullet}>•</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.driverText}>{action}</Text>
                  {rationale && <Text style={styles.mutedTextSm}>{rationale}</Text>}
                </View>
              </View>
            );
          })}
        </View>
      )}

      {insights.generated_at && (
        <Text style={[styles.mutedTextSm, { marginTop: 10 }]}>
          Generated {formatTestDate(insights.generated_at)}
        </Text>
      )}
    </View>
  );
}

function FormattedInsightsBlocks({ text }: { text: string }) {
  const blocks = useMemo(() => formatInsightsText(text), [text]);
  if (blocks.length === 0) {
    return <Text style={styles.summaryText}>{text}</Text>;
  }
  return (
    <View style={{ gap: 6 }}>
      {blocks.map((b, i) =>
        b.kind === 'heading' ? (
          <Text key={i} style={styles.insightsHeading}>{b.text}</Text>
        ) : (
          <Text key={i} style={styles.insightsBody}>{b.text}</Text>
        ),
      )}
    </View>
  );
}

function SystemContextCard({
  systemName,
  content,
  loading,
  error,
}: {
  systemName: string;
  content: string | null;
  loading: boolean;
  error: string | null;
}) {
  const unwrapped = useMemo(() => (content ? unwrapInsightsContent(content) : ''), [content]);
  return (
    <View style={styles.card}>
      <Text style={styles.cardLabel}>{systemName.toUpperCase()} HEALTH CONTEXT</Text>
      {loading ? (
        <View style={[styles.inlineRow, { marginTop: 8 }]}>
          <ActivityIndicator size="small" color={Colors.TEXT_SECONDARY} />
          <Text style={styles.mutedText}>Loading context…</Text>
        </View>
      ) : error ? (
        <Text style={[styles.errorTextSm, { marginTop: 8 }]}>{error}</Text>
      ) : unwrapped ? (
        <View style={{ marginTop: 8 }}>
          <FormattedInsightsBlocks text={unwrapped} />
        </View>
      ) : (
        <Text style={[styles.mutedText, { marginTop: 8 }]}>
          No context available for this system yet.
        </Text>
      )}
    </View>
  );
}

function TrendsCard({
  trends,
  loading,
  error,
}: {
  trends: TrendMetric[];
  loading: boolean;
  error: string | null;
}) {
  const [open, setOpen] = useState(false);
  const hasData = trends.some(t => t.series && t.series.length > 0);

  return (
    <View style={styles.section}>
      <TouchableOpacity
        onPress={() => setOpen(v => !v)}
        activeOpacity={0.7}
        style={styles.sectionHead}
      >
        <Text style={styles.sectionLabel}>📈 TRENDS{hasData ? ` (${trends.length})` : ''}</Text>
        <Text style={styles.collapseChevron}>{open ? '⌃' : '⌄'}</Text>
      </TouchableOpacity>
      {open && (
        <View style={styles.evidenceCard}>
          {loading ? (
            <View style={[styles.inlineRow, { padding: 14 }]}>
              <ActivityIndicator size="small" color={Colors.TEXT_SECONDARY} />
              <Text style={styles.mutedText}>Loading trends…</Text>
            </View>
          ) : error ? (
            <Text style={[styles.errorTextSm, { padding: 14 }]}>{error}</Text>
          ) : !hasData ? (
            <Text style={[styles.mutedText, { padding: 14 }]}>
              No trend data yet. Upload more lab results over time to see trends here.
            </Text>
          ) : (
            trends.map((t, i) => {
              const latest = t.series[t.series.length - 1];
              return (
                <View
                  key={`${t.metric_name}-${i}`}
                  style={[
                    styles.trendRow,
                    i < trends.length - 1 && styles.rowDivider,
                  ]}
                >
                  <View style={styles.trendHead}>
                    <Text style={styles.trendName} numberOfLines={1}>{t.metric_name}</Text>
                    {latest && (
                      <Text style={styles.trendLatest}>
                        {latest.v}
                        {t.range_band
                          ? `  (${t.range_band.min}–${t.range_band.max})`
                          : ''}
                      </Text>
                    )}
                  </View>
                  <Sparkline series={t.series} rangeBand={t.range_band} />
                  <Text style={styles.trendMeta}>
                    {t.points_count} point{t.points_count === 1 ? '' : 's'}
                    {latest ? ` · latest ${formatTestDate(latest.t)}` : ''}
                  </Text>
                </View>
              );
            })
          )}
        </View>
      )}
    </View>
  );
}

function RelatedSymptomsCard({
  symptoms,
  insight,
  loading,
  error,
}: {
  symptoms: SystemSymptom[];
  insight: string | null;
  loading: boolean;
  error: string | null;
}) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <Text style={styles.sectionLabel}>RELATED SYMPTOMS</Text>
        {symptoms.length > 0 && (
          <Text style={styles.countBadge}>{symptoms.length}</Text>
        )}
      </View>

      {loading ? (
        <View style={styles.inlineRow}>
          <ActivityIndicator size="small" color={Colors.TEXT_SECONDARY} />
          <Text style={styles.mutedText}>Analyzing symptoms…</Text>
        </View>
      ) : error ? (
        <Text style={styles.errorTextSm}>{error}</Text>
      ) : symptoms.length === 0 ? (
        <Text style={styles.mutedText}>No symptoms logged for this system.</Text>
      ) : (
        <>
          {insight && (
            <Text style={[styles.mutedText, { marginBottom: 10, lineHeight: 19 }]}>
              {insight}
            </Text>
          )}
          <View style={styles.evidenceCard}>
            {symptoms.map((s, i) => (
              <View
                key={s.id}
                style={[
                  styles.symptomRow,
                  i < symptoms.length - 1 && styles.rowDivider,
                ]}
              >
                <Text style={styles.symptomName} numberOfLines={2}>{s.symptom}</Text>
                <Text style={styles.symptomMeta} numberOfLines={1}>
                  {[s.location, s.frequency, s.duration.replace(/_/g, ' ')].filter(Boolean).join(' · ')}
                </Text>
                {s.notes && (
                  <Text style={styles.symptomNotes} numberOfLines={2}>{s.notes}</Text>
                )}
              </View>
            ))}
          </View>
        </>
      )}
    </View>
  );
}

function MetricsSection({
  label,
  metrics,
  defaultOpen,
}: {
  label: string;
  metrics: SystemMetric[];
  defaultOpen: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());

  const toggleRow = (name: string) => {
    setExpanded(prev => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  };

  return (
    <View style={styles.section}>
      <TouchableOpacity
        onPress={() => setOpen(v => !v)}
        activeOpacity={0.7}
        style={styles.sectionHead}
      >
        <Text style={styles.sectionLabel}>{label}</Text>
        <Text style={styles.collapseChevron}>{open ? '⌃' : '⌄'}</Text>
      </TouchableOpacity>
      {open && (
        <View style={styles.evidenceCard}>
          {metrics.map((m, i) => (
            <MetricRow
              key={`${m.metric_name}-${m.id}`}
              metric={m}
              expanded={expanded.has(m.metric_name)}
              isLast={i === metrics.length - 1}
              onToggle={() => toggleRow(m.metric_name)}
            />
          ))}
        </View>
      )}
    </View>
  );
}

function MetricRow({
  metric,
  expanded,
  isLast,
  onToggle,
}: {
  metric: SystemMetric;
  expanded: boolean;
  isLast: boolean;
  onToggle: () => void;
}) {
  const oor = metric.is_in_range === false;
  const parsedRange = parseReferenceRange(metric.reference_range);
  const canExpand = parsedRange !== null;
  const valueStr =
    metric.metric_value !== null && metric.metric_value !== undefined && metric.metric_value !== ''
      ? `${metric.metric_value}${metric.metric_unit ? ` ${metric.metric_unit}` : ''}`
      : '—';

  return (
    <TouchableOpacity
      style={[
        styles.evidenceRow,
        !isLast && styles.rowDivider,
        oor && styles.evidenceRowOor,
      ]}
      activeOpacity={canExpand ? 0.7 : 1}
      onPress={() => { if (canExpand) onToggle(); }}
    >
      <View style={styles.evidenceTopRow}>
        <View style={styles.evidenceNameBox}>
          {metric.is_key_metric && <View style={styles.keyDot} />}
          <Text style={styles.evidenceName} numberOfLines={2}>{metric.metric_name}</Text>
        </View>
        <View style={styles.evidenceRightBox}>
          <Text style={[styles.evidenceValue, oor && styles.evidenceValueOor]}>
            {valueStr}
          </Text>
          {metric.is_in_range === false ? (
            <View style={styles.oorChip}>
              <Text style={styles.oorChipText}>Out of range</Text>
            </View>
          ) : metric.is_in_range === true ? (
            <Text style={styles.normalText}>Normal</Text>
          ) : null}
          {canExpand && <Text style={styles.infoIcon}>{expanded ? '✕' : 'ⓘ'}</Text>}
        </View>
      </View>

      {expanded && parsedRange && (
        <View style={styles.expandedPanel}>
          <View style={styles.expandedMetaRow}>
            <View style={styles.expandedMetaCol}>
              <Text style={styles.expandedLabel}>VALUE</Text>
              <Text style={[styles.expandedValue, oor && styles.evidenceValueOor]}>
                {valueStr}
              </Text>
            </View>
            <View style={styles.expandedMetaCol}>
              <Text style={styles.expandedLabel}>DATE</Text>
              <Text style={styles.expandedMuted}>{formatTestDate(metric.test_date)}</Text>
            </View>
          </View>
          <View style={styles.expandedBarWrap}>
            <MicroRangeBar
              value={parseFloat(metric.metric_value) as any}
              min={parsedRange.min}
              max={parsedRange.max}
              outOfRange={oor}
            />
            <Text style={styles.expandedMuted}>
              Normal Range: {parsedRange.min}–{parsedRange.max}
              {metric.metric_unit ? ` ${metric.metric_unit}` : ''}
            </Text>
          </View>
        </View>
      )}
    </TouchableOpacity>
  );
}

function CustomMetricsSection({ metrics }: { metrics: CustomMetric[] }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.section}>
      <TouchableOpacity
        onPress={() => setOpen(v => !v)}
        activeOpacity={0.7}
        style={styles.sectionHead}
      >
        <Text style={styles.sectionLabel}>CUSTOM METRICS ({metrics.length})</Text>
        <Text style={styles.collapseChevron}>{open ? '⌃' : '⌄'}</Text>
      </TouchableOpacity>
      {open && (
        <View style={styles.evidenceCard}>
          {metrics.map((m, i) => {
            const hasRange =
              m.normal_range_min !== null && m.normal_range_max !== null;
            const valueStr =
              m.value !== null && m.value !== undefined && m.value !== ''
                ? `${m.value}${m.units ? ` ${m.units}` : ''}`
                : '—';
            return (
              <View
                key={m.id}
                style={[
                  styles.evidenceRow,
                  i < metrics.length - 1 && styles.rowDivider,
                ]}
              >
                <View style={styles.evidenceTopRow}>
                  <View style={styles.evidenceNameBox}>
                    <Text style={styles.evidenceName} numberOfLines={2}>{m.metric_name}</Text>
                  </View>
                  <View style={styles.evidenceRightBox}>
                    <Text style={styles.evidenceValue}>{valueStr}</Text>
                  </View>
                </View>
                {hasRange && (
                  <View style={styles.expandedBarWrap}>
                    <MicroRangeBar
                      value={parseFloat(m.value) as any}
                      min={m.normal_range_min as number}
                      max={m.normal_range_max as number}
                      outOfRange={false}
                    />
                  </View>
                )}
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

function AdditionalInsightsCard({
  additional,
  systemName,
  generating,
  generateError,
  onGenerate,
  disabledReason,
}: {
  additional: AdditionalInsights | null;
  systemName: string;
  generating: boolean;
  generateError: string | null;
  onGenerate: () => void;
  disabledReason: string | null;
}) {
  const [open, setOpen] = useState(false);
  const unwrapped = useMemo(
    () => (additional ? unwrapInsightsContent(additional.content) : ''),
    [additional],
  );

  return (
    <View style={styles.card}>
      <TouchableOpacity
        onPress={() => setOpen(v => !v)}
        activeOpacity={0.7}
        style={styles.cardHeader}
      >
        <Text style={styles.cardLabel}>🧠 ADDITIONAL INSIGHTS</Text>
        <Text style={styles.collapseChevron}>{open ? '⌃' : '⌄'}</Text>
      </TouchableOpacity>

      {open && (
        <>
          {additional ? (
            <View style={{ marginTop: 10 }}>
              <FormattedInsightsBlocks text={unwrapped} />
              <Text style={[styles.mutedTextSm, { marginTop: 10 }]}>
                Generated {formatTestDate(additional.generatedAt)}
              </Text>
              <TouchableOpacity
                onPress={onGenerate}
                disabled={generating || !!disabledReason}
                activeOpacity={0.7}
                style={{ alignSelf: 'flex-start', marginTop: 6 }}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Text
                  style={[
                    styles.refreshText,
                    (generating || !!disabledReason) && { opacity: 0.4 },
                  ]}
                >
                  ↻ Regenerate
                </Text>
              </TouchableOpacity>
              {generating && (
                <Text style={[styles.mutedTextSm, { marginTop: 4 }]}>Refreshing…</Text>
              )}
            </View>
          ) : (
            <View style={{ marginTop: 10 }}>
              <Text style={styles.mutedText}>
                Deeper AI analysis of your {systemName} data.
              </Text>
              <TouchableOpacity
                style={[
                  styles.generateBtn,
                  (generating || !!disabledReason) && { opacity: 0.4 },
                ]}
                disabled={generating || !!disabledReason}
                activeOpacity={0.8}
                onPress={onGenerate}
              >
                {generating ? (
                  <View style={styles.inlineRow}>
                    <ActivityIndicator size="small" color={Colors.BLUE} />
                    <Text style={styles.generateBtnText}>Generating…</Text>
                  </View>
                ) : (
                  <Text style={styles.generateBtnText}>Generate insights</Text>
                )}
              </TouchableOpacity>
              {disabledReason && (
                <Text style={[styles.mutedTextSm, { marginTop: 8 }]}>{disabledReason}</Text>
              )}
            </View>
          )}

          {generateError && (
            <View style={styles.inlineError}>
              <Text style={styles.inlineErrorText}>{generateError}</Text>
              <TouchableOpacity onPress={onGenerate} activeOpacity={0.7}>
                <Text style={styles.inlineErrorAction}>Retry</Text>
              </TouchableOpacity>
            </View>
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },

  // Pill toggle
  pillRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    paddingHorizontal: Spacing.H_MARGIN,
    paddingVertical: 10,
    gap: 8,
    borderBottomWidth: 0.5,
    borderBottomColor: Colors.BORDER_SUBTLE,
  },
  pill: {
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: Radii.PILL,
    borderWidth: 0.5,
    borderColor: Colors.BORDER_DEFAULT,
  },
  pillActive: {
    backgroundColor: Colors.BLUE,
    borderColor: Colors.BLUE,
  },
  pillText: {
    color: Colors.TEXT_SECONDARY,
    fontSize: 13,
    fontWeight: '500',
  },
  pillTextActive: {
    color: '#fff',
    fontWeight: '600',
  },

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
    flex: 1, color: Colors.TEXT_WHITE, fontSize: 17, fontWeight: '600', textAlign: 'center',
  },
  centerState: {
    flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 60, gap: 14, paddingHorizontal: 20,
  },
  errorText: { color: '#f87171', fontSize: 14, textAlign: 'center' },
  errorTextSm: { color: '#f87171', fontSize: 12 },
  retryBtn: {
    backgroundColor: '#0e1f3a',
    borderWidth: 0.5,
    borderColor: Colors.BORDER_BLUE,
    borderRadius: Radii.PILL,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  retryText: { color: Colors.BLUE, fontSize: 13, fontWeight: '600' },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 4,
  },
  systemTitle: { color: Colors.TEXT_WHITE, fontSize: 22, fontWeight: '700', flexShrink: 1 },
  description: { color: Colors.TEXT_SECONDARY, fontSize: 13, marginBottom: 16 },
  card: {
    borderWidth: 0.5,
    borderColor: Colors.BORDER_DEFAULT,
    borderRadius: Radii.TILE,
    padding: 14,
    backgroundColor: Colors.BG_CARD,
    marginBottom: 16,
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardLabel: {
    color: Colors.TEXT_SECONDARY, fontSize: 11, fontWeight: '700', letterSpacing: 1.2,
  },
  refreshText: { color: Colors.TEXT_SECONDARY, fontSize: 12 },
  summaryText: { color: Colors.TEXT_WHITE, fontSize: 14, lineHeight: 21 },
  mutedText: { color: Colors.TEXT_SECONDARY, fontSize: 13, lineHeight: 19 },
  mutedTextSm: { color: Colors.TEXT_SECONDARY, fontSize: 12 },
  inlineRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  inlineError: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(248,113,113,0.08)',
    borderWidth: 0.5,
    borderColor: 'rgba(248,113,113,0.3)',
    borderRadius: 10,
    padding: 10,
  },
  inlineErrorText: { color: '#f87171', fontSize: 12, flex: 1 },
  inlineErrorAction: { color: '#f87171', fontSize: 12, fontWeight: '700' },
  section: { marginBottom: 18 },
  sectionHead: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10,
  },
  sectionLabel: {
    color: Colors.TEXT_SECONDARY, fontSize: 11, fontWeight: '700', letterSpacing: 1.2,
  },
  countBadge: { color: Colors.TEXT_TERTIARY, fontSize: 12 },
  collapseChevron: { color: Colors.TEXT_SECONDARY, fontSize: 12, opacity: 0.6 },
  driverRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginBottom: 6 },
  driverBullet: { color: '#F59E0B', fontSize: 16, lineHeight: 20 },
  driverText: { color: Colors.TEXT_WHITE, fontSize: 14, flex: 1, lineHeight: 20 },
  evidenceCard: {
    borderWidth: 0.5,
    borderColor: Colors.BORDER_DEFAULT,
    borderRadius: Radii.TILE,
    overflow: 'hidden',
    backgroundColor: Colors.BG_CARD,
  },
  rowDivider: { borderBottomWidth: 0.5, borderBottomColor: Colors.BORDER_SUBTLE },
  evidenceRow: { paddingHorizontal: 14, paddingVertical: 10 },
  evidenceRowOor: { backgroundColor: 'rgba(245,158,11,0.05)' },
  evidenceTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  evidenceNameBox: { flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1, paddingRight: 10 },
  keyDot: {
    width: 6, height: 6, borderRadius: 3, backgroundColor: Colors.TEXT_SECONDARY, opacity: 0.5,
  },
  evidenceName: { color: Colors.TEXT_WHITE, fontSize: 13, flex: 1 },
  evidenceRightBox: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  evidenceValue: { color: Colors.TEXT_WHITE, fontSize: 13 },
  evidenceValueOor: { color: '#F59E0B', fontWeight: '600' },
  oorChip: {
    backgroundColor: 'rgba(245,158,11,0.15)',
    borderRadius: Radii.PILL,
    paddingHorizontal: 10,
    paddingVertical: 2,
  },
  oorChipText: { color: '#F59E0B', fontSize: 11, fontWeight: '600' },
  normalText: { color: Colors.TEXT_SECONDARY, fontSize: 12 },
  infoIcon: { color: Colors.TEXT_SECONDARY, fontSize: 14, opacity: 0.7 },
  expandedPanel: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 0.5,
    borderTopColor: Colors.BORDER_SUBTLE,
    gap: 12,
  },
  expandedMetaRow: { flexDirection: 'row', gap: 24 },
  expandedMetaCol: { gap: 3 },
  expandedLabel: {
    color: Colors.TEXT_SECONDARY, fontSize: 10, fontWeight: '700', letterSpacing: 0.6, opacity: 0.6,
  },
  expandedValue: { color: Colors.TEXT_WHITE, fontSize: 13 },
  expandedMuted: { color: Colors.TEXT_SECONDARY, fontSize: 11 },
  expandedBarWrap: { alignItems: 'flex-start', gap: 8, marginTop: 10 },
  symptomRow: { paddingHorizontal: 14, paddingVertical: 10, gap: 3 },
  symptomName: { color: Colors.TEXT_WHITE, fontSize: 13, fontWeight: '600' },
  symptomMeta: { color: Colors.TEXT_SECONDARY, fontSize: 12 },
  symptomNotes: { color: Colors.TEXT_SECONDARY, fontSize: 12, opacity: 0.8 },
  generateBtn: {
    marginTop: 12,
    backgroundColor: '#0e1f3a',
    borderWidth: 0.5,
    borderColor: Colors.BORDER_BLUE,
    borderRadius: Radii.PILL,
    paddingHorizontal: 18,
    paddingVertical: 10,
    alignSelf: 'flex-start',
  },
  generateBtnText: { color: Colors.BLUE, fontSize: 13, fontWeight: '600' },
  imagingFooter: {
    paddingVertical: 10,
    alignItems: 'center',
  },
  imagingFooterText: { color: Colors.TEXT_TERTIARY, fontSize: 12 },
  trendsPlaceholder: {
    color: Colors.TEXT_TERTIARY,
    fontSize: 11,
    textAlign: 'center',
    opacity: 0.6,
    marginTop: 4,
  },
  statusPill: {
    backgroundColor: 'rgba(59,130,246,0.12)',
    borderWidth: 0.5,
    borderColor: Colors.BORDER_BLUE,
    borderRadius: Radii.PILL,
    paddingHorizontal: 10,
    paddingVertical: 2,
  },
  statusPillText: {
    color: Colors.BLUE,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  subLabel: {
    color: Colors.TEXT_SECONDARY,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.2,
    opacity: 0.8,
    marginBottom: 6,
  },
  oorBlock: {
    paddingVertical: 8,
    borderTopWidth: 0.5,
    borderTopColor: Colors.BORDER_SUBTLE,
    gap: 3,
  },
  oorName: { color: Colors.TEXT_WHITE, fontSize: 13, fontWeight: '600' },
  oorMeta: { color: '#F59E0B', fontSize: 12, fontWeight: '600' },
  oorBody: { color: Colors.TEXT_WHITE, fontSize: 13, lineHeight: 19 },
  oorMuted: { color: Colors.TEXT_SECONDARY, fontSize: 12, lineHeight: 18 },
  oorRec: { color: Colors.BLUE, fontSize: 12, lineHeight: 18 },
  insightsHeading: {
    color: Colors.TEXT_WHITE,
    fontSize: 14,
    fontWeight: '700',
    marginTop: 6,
  },
  insightsBody: {
    color: Colors.TEXT_WHITE,
    fontSize: 13,
    lineHeight: 20,
  },
  trendRow: { padding: 14, gap: 6 },
  trendHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  trendName: { color: Colors.TEXT_WHITE, fontSize: 13, fontWeight: '600', flex: 1 },
  trendLatest: { color: Colors.TEXT_SECONDARY, fontSize: 12 },
  trendMeta: { color: Colors.TEXT_TERTIARY, fontSize: 11 },
});
