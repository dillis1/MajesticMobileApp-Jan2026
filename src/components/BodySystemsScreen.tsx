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
import { useBodySystems } from '../hooks/useBodySystems';
import SystemListRow from './bodySystems/SystemListRow';
import SystemDetailView from './bodySystems/SystemDetailView';

interface Props {
  onBack: () => void;
  onOpenUpload: () => void;
  tabBarHeight: number;
}

type ScreenView =
  | { kind: 'list' }
  | {
      kind: 'detail';
      systemId: number;
      systemName: string;
      color: string;
      imagingCount: number;
      totalMetrics: number;
    };

function showNotFoundToast() {
  if (Platform.OS === 'android') {
    ToastAndroid.show('That system is no longer available', ToastAndroid.SHORT);
  } else {
    Alert.alert('Not found', 'That system is no longer available.');
  }
}

export default function BodySystemsScreen({ onBack, onOpenUpload, tabBarHeight }: Props) {
  const insets = useSafeAreaInsets();
  const { systems, loading, refreshing, error, refresh, reload } = useBodySystems();
  const [view, setView] = useState<ScreenView>({ kind: 'list' });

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
      <SystemDetailView
        key={view.systemId}
        systemId={view.systemId}
        systemName={view.systemName}
        initialColor={view.color}
        initialImagingCount={view.imagingCount}
        initialTotalMetrics={view.totalMetrics}
        onBack={() => setView({ kind: 'list' })}
        onNotFound={() => {
          setView({ kind: 'list' });
          showNotFoundToast();
          reload();
        }}
        onOpenUpload={onOpenUpload}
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
        <Text style={styles.headerTitle}>Body Systems</Text>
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
            <Text style={styles.stateText}>Loading body systems…</Text>
          </View>
        ) : error ? (
          <View style={styles.centerState}>
            <Text style={styles.errorText}>{error}</Text>
            <TouchableOpacity style={styles.retryBtn} onPress={reload}>
              <Text style={styles.retryText}>Try again</Text>
            </TouchableOpacity>
          </View>
        ) : systems.length === 0 ? (
          <View style={styles.centerState}>
            <Text style={styles.stateText}>No data yet.</Text>
          </View>
        ) : (
          <View style={styles.listCard}>
            {systems.map((item, i) => (
              <SystemListRow
                key={item.id}
                item={item}
                isLast={i === systems.length - 1}
                onPress={() =>
                  setView({
                    kind: 'detail',
                    systemId: item.id,
                    systemName: item.name,
                    color: String(item.color),
                    imagingCount: item.imagingStudiesCount,
                    totalMetrics: item.totalMetricsCount,
                  })
                }
              />
            ))}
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
});
