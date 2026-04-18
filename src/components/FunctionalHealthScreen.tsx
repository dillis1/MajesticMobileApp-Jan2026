import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
  RefreshControl,
  BackHandler,
  ToastAndroid,
  Platform,
  Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, Radii, Spacing } from '../constants/designTokens';
import { useFunctionalHealth } from '../hooks/useFunctionalHealth';
import StatusChip from './functionalHealth/StatusChip';
import AreaDetailView from './functionalHealth/AreaDetailView';

interface Props {
  onBack: () => void;
  tabBarHeight: number;
}

type ScreenView = { kind: 'list' } | { kind: 'detail'; areaName: string };

function showNotFoundToast() {
  if (Platform.OS === 'android') {
    ToastAndroid.show('That area is no longer available', ToastAndroid.SHORT);
  } else {
    Alert.alert('Not found', 'That area is no longer available.');
  }
}

export default function FunctionalHealthScreen({ onBack, tabBarHeight }: Props) {
  const insets = useSafeAreaInsets();
  const { areas, loading, refreshing, error, refresh, reload } = useFunctionalHealth();
  const [view, setView] = useState<ScreenView>({ kind: 'list' });

  // Android hardware back: pop detail→list before popping list→Hub.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (view.kind === 'detail') {
        setView({ kind: 'list' });
        return true;
      }
      onBack();
      return true;
    });
    return () => sub.remove();
  }, [view.kind, onBack]);

  if (view.kind === 'detail') {
    return (
      <AreaDetailView
        key={view.areaName}
        areaName={view.areaName}
        onBack={() => setView({ kind: 'list' })}
        onNotFound={() => {
          setView({ kind: 'list' });
          showNotFoundToast();
          reload();
        }}
        tabBarHeight={tabBarHeight}
      />
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: Colors.BG_PRIMARY }]}>
      <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
        <TouchableOpacity onPress={onBack} style={styles.iconBtn} activeOpacity={0.7}>
          <Text style={styles.backChevron}>‹</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Functional Health Areas</Text>
        <View style={styles.iconBtn} />
      </View>

      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: Spacing.H_MARGIN,
          paddingTop: 14,
          paddingBottom: tabBarHeight + 20,
          flexGrow: 1,
        }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={Colors.BLUE} />
        }
        showsVerticalScrollIndicator={false}
      >
        {loading ? (
          <View style={styles.centerState}>
            <ActivityIndicator color={Colors.BLUE} />
            <Text style={styles.stateText}>Loading health areas…</Text>
          </View>
        ) : error ? (
          <View style={styles.centerState}>
            <Text style={styles.errorText}>{error}</Text>
            <TouchableOpacity style={styles.retryBtn} onPress={reload}>
              <Text style={styles.retryText}>Try again</Text>
            </TouchableOpacity>
          </View>
        ) : areas.length === 0 ? (
          <View style={styles.centerState}>
            <Text style={styles.stateText}>No health areas available.</Text>
          </View>
        ) : (
          <View style={styles.listCard}>
            {areas.map((area, i) => {
              const isLast = i === areas.length - 1;
              const isNoData = area.status === 'No Data';
              return (
                <TouchableOpacity
                  key={area.name}
                  activeOpacity={0.75}
                  onPress={() => setView({ kind: 'detail', areaName: area.name })}
                  style={[
                    styles.row,
                    !isLast && styles.rowBorder,
                    isNoData && { opacity: 0.5 },
                  ]}
                >
                  <Text style={styles.areaName}>{area.name}</Text>
                  <View style={styles.rowRight}>
                    <StatusChip status={area.status} />
                    <Text style={styles.chevron}>›</Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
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
  iconBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  backChevron: { color: Colors.TEXT_WHITE, fontSize: 30, lineHeight: 32, fontWeight: '300' },
  headerTitle: {
    flex: 1, color: Colors.TEXT_WHITE, fontSize: 17, fontWeight: '600', textAlign: 'center',
  },
  centerState: {
    alignItems: 'center', justifyContent: 'center', paddingVertical: 60, gap: 14,
  },
  stateText: { color: Colors.TEXT_SECONDARY, fontSize: 14, textAlign: 'center' },
  errorText: { color: '#f87171', fontSize: 14, textAlign: 'center' },
  retryBtn: {
    backgroundColor: '#0e1f3a',
    borderWidth: 0.5,
    borderColor: Colors.BORDER_BLUE,
    borderRadius: Radii.PILL,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  retryText: { color: Colors.BLUE, fontSize: 13, fontWeight: '600' },
  listCard: {
    backgroundColor: Colors.BG_CARD,
    borderWidth: 0.5,
    borderColor: Colors.BORDER_DEFAULT,
    borderRadius: Radii.TILE,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: Spacing.ROW_PADDING_V,
    paddingHorizontal: Spacing.ROW_PADDING_H,
    gap: 10,
  },
  rowBorder: { borderBottomWidth: 0.5, borderBottomColor: Colors.BORDER_SUBTLE },
  areaName: {
    color: Colors.TEXT_WHITE,
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    flex: 1,
  },
  rowRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  chevron: { color: Colors.TEXT_TERTIARY, fontSize: 22, lineHeight: 24 },
});
