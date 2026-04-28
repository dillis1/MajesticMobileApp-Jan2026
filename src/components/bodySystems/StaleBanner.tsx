import React from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator, StyleSheet } from 'react-native';
import { Colors, Radii } from '../../constants/designTokens';
import type { CacheStatus } from '../../types/bodySystems';

interface Props {
  status: CacheStatus;
  onRefresh: () => void;
  refreshing: boolean;
  error: string | null;
}

export default function StaleBanner({ status, onRefresh, refreshing, error }: Props) {
  const isLabsStale = status === 'stale_labs';

  return (
    <View style={[styles.banner, isLabsStale ? styles.bannerAmber : styles.bannerGrey]}>
      <Text style={[styles.message, isLabsStale ? styles.messageAmber : styles.messageGrey]}>
        {isLabsStale
          ? 'Your labs have changed. Tap Refresh to update insights.'
          : 'Insights are over 30 days old. Tap Refresh to update.'}
      </Text>
      {error && <Text style={styles.errorText}>{error}</Text>}
      <TouchableOpacity
        style={[styles.btn, isLabsStale ? styles.btnAmber : styles.btnGrey, refreshing && styles.btnDisabled]}
        onPress={onRefresh}
        disabled={refreshing}
        activeOpacity={0.75}
      >
        {refreshing ? (
          <ActivityIndicator size="small" color={isLabsStale ? '#92400e' : Colors.TEXT_SECONDARY} />
        ) : (
          <Text style={[styles.btnText, isLabsStale ? styles.btnTextAmber : styles.btnTextGrey]}>
            Refresh
          </Text>
        )}
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    borderRadius: Radii.TILE,
    borderWidth: 0.5,
    padding: 14,
    gap: 10,
    marginTop: 8,
  },

  // stale_labs — amber
  bannerAmber: {
    backgroundColor: 'rgba(245,158,11,0.08)',
    borderColor: 'rgba(245,158,11,0.35)',
  },
  messageAmber: {
    color: '#fbbf24',
  },
  btnAmber: {
    backgroundColor: 'rgba(245,158,11,0.15)',
    borderColor: 'rgba(245,158,11,0.4)',
  },
  btnTextAmber: {
    color: '#fbbf24',
  },

  // stale_age — subtle grey
  bannerGrey: {
    backgroundColor: Colors.BG_CARD,
    borderColor: Colors.BORDER_DEFAULT,
  },
  messageGrey: {
    color: Colors.TEXT_SECONDARY,
  },
  btnGrey: {
    backgroundColor: 'transparent',
    borderColor: Colors.BORDER_DEFAULT,
  },
  btnTextGrey: {
    color: Colors.TEXT_SECONDARY,
  },

  message: {
    fontSize: 13,
    lineHeight: 18,
  },
  errorText: {
    color: '#f87171',
    fontSize: 12,
  },
  btn: {
    alignSelf: 'flex-start',
    borderWidth: 0.5,
    borderRadius: Radii.PILL,
    paddingHorizontal: 14,
    paddingVertical: 7,
    minWidth: 72,
    alignItems: 'center',
  },
  btnText: {
    fontSize: 13,
    fontWeight: '600',
  },
  btnDisabled: {
    opacity: 0.5,
  },
});
