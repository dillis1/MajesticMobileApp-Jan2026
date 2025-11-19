import React, { memo, useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { StabilityBand, StabilityStatus } from '../../types/health';
import { HEALTH_COLORS, STABILITY_BANDS, STABILITY_STATUS_INFO } from '../../constants/healthConstants';
import CircularMetric from './CircularMetric';

interface StabilityMonitorCardProps {
  stabilityScore: number;
  stabilityBand: StabilityBand;
  stabilityStatus: StabilityStatus;
  isProvisional: boolean;
  validNights30d: number;
  validNights90d: number;
  missingNights: number;
  trend30d: number;
  trend90d: number;
  onPress?: () => void;
  size?: number;
}

const StabilityMonitorCard: React.FC<StabilityMonitorCardProps> = memo(({
  stabilityScore,
  stabilityBand,
  stabilityStatus,
  isProvisional,
  validNights30d,
  validNights90d,
  missingNights,
  trend30d,
  trend90d,
  onPress,
  size = 160,
}) => {
  // Calculate status color based on band
  const statusColor = useMemo(() => {
    return STABILITY_BANDS[stabilityBand.toLowerCase()]?.color || HEALTH_COLORS.text.secondary;
  }, [stabilityBand]);

  // Get status information
  const statusInfo = useMemo(() => {
    return STABILITY_STATUS_INFO[stabilityStatus] || STABILITY_STATUS_INFO.collecting_data;
  }, [stabilityStatus]);

  // Format trend indicators
  const trendIndicator = useMemo(() => {
    if (trend30d > 0) return '↗️';
    if (trend30d < 0) return '↘️';
    return '➡️';
  }, [trend30d]);

  // Calculate progress for circular metric (0-100)
  const progress = useMemo(() => {
    return Math.max(0, Math.min(100, stabilityScore));
  }, [stabilityScore]);

  // Format status text with additional info
  const statusText = useMemo(() => {
    if (stabilityStatus === 'collecting_data') {
      return `Need ${21 - validNights30d} more nights`;
    }
    if (stabilityStatus === 'frozen_due_to_gap') {
      return `${missingNights} missing nights`;
    }
    if (isProvisional) {
      return 'Provisional Score';
    }
    return statusInfo.message;
  }, [stabilityStatus, validNights30d, missingNights, isProvisional, statusInfo]);

  // Format nights info
  const nightsInfo = useMemo(() => {
    return `${validNights30d}/30 nights`;
  }, [validNights30d]);

  const CardContent: React.FC = () => (
    <View style={styles.container}>
      <CircularMetric
        title="Stability"
        value={stabilityScore.toString()}
        unit="%"
        icon="📊"
        progress={progress}
        color="stability"
        size={size}
      />
      
      {/* Status and band information */}
      <View style={styles.statusContainer}>
        <Text style={[styles.statusText, { color: statusColor }]}>
          {statusText}
        </Text>
        
        {/* Band indicator */}
        <View style={styles.bandContainer}>
          <View style={[styles.bandIndicator, { backgroundColor: statusColor }]} />
          <Text style={[styles.bandText, { color: statusColor }]}>
            {stabilityBand}
          </Text>
        </View>
        
        {/* Nights and trend info */}
        <View style={styles.infoContainer}>
          <Text style={styles.infoText}>
            {nightsInfo}
          </Text>
          {trend30d !== 0 && (
            <Text style={styles.trendText}>
              {trendIndicator} {Math.abs(trend30d)}
            </Text>
          )}
        </View>
        
        {/* Additional status info for specific states */}
        {stabilityStatus === 'collecting_data' && (
          <Text style={styles.hintText}>
            Collecting data for initial assessment
          </Text>
        )}
        
        {stabilityStatus === 'frozen_due_to_gap' && (
          <Text style={styles.hintText}>
            Score frozen due to data gaps
          </Text>
        )}
        
        {isProvisional && stabilityStatus === 'provisional' && (
          <Text style={styles.hintText}>
            Score will stabilize with more data
          </Text>
        )}
      </View>
    </View>
  );

  if (onPress) {
    return (
      <TouchableOpacity 
        style={styles.metricContainer}
        onPress={onPress}
        activeOpacity={0.7}
      >
        <CardContent />
      </TouchableOpacity>
    );
  }

  return (
    <View style={styles.metricContainer}>
      <CardContent />
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  metricContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 8,
    paddingVertical: 8,
  },
  statusContainer: {
    alignItems: 'center',
    marginTop: 8,
    paddingHorizontal: 8,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
    marginBottom: 4,
  },
  bandContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  bandIndicator: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 6,
  },
  bandText: {
    fontSize: 11,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  infoContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoText: {
    fontSize: 10,
    color: HEALTH_COLORS.text.secondary,
    marginRight: 8,
  },
  trendText: {
    fontSize: 10,
    color: HEALTH_COLORS.text.secondary,
  },
  hintText: {
    fontSize: 9,
    color: HEALTH_COLORS.text.muted,
    textAlign: 'center',
    marginTop: 2,
    fontStyle: 'italic',
  },
});

export default StabilityMonitorCard;


