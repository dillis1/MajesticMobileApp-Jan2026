import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ActionSheetIOS,
  Platform,
  Alert,
  Modal,
  Pressable,
  StyleSheet,
} from 'react-native';
import { Colors, Radii } from '../../constants/designTokens';
import DocumentPicker, { types } from 'react-native-document-picker';
import {
  launchCamera,
  launchImageLibrary,
  type Asset,
} from 'react-native-image-picker';
import { prepareUploadFile, FileValidationError, type PreparedFile } from '../../services/labs/fileUpload';

interface Props {
  value: PreparedFile | null;
  onChange: (file: PreparedFile | null) => void;
  disabled?: boolean;
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function FilePickerButton({ value, onChange, disabled }: Props) {
  const [androidSheet, setAndroidSheet] = useState(false);

  const handlePick = async (fn: () => Promise<any>) => {
    try {
      const raw = await fn();
      if (!raw) return;
      const prepared = await prepareUploadFile(raw);
      onChange(prepared);
    } catch (e: any) {
      if (e instanceof FileValidationError) {
        Alert.alert('Can’t use that file', e.message);
        return;
      }
      if (e?.code === 'DOCUMENT_PICKER_CANCELED' || DocumentPicker.isCancel?.(e)) return;
      if (e?.errorCode === 'camera_unavailable' || e?.didCancel) return;
      Alert.alert('Something went wrong', e?.message ?? 'Unknown error.');
    }
  };

  const pickCamera = () =>
    handlePick(async () => {
      const res = await launchCamera({ mediaType: 'photo', cameraType: 'back', saveToPhotos: false });
      return assetToRaw(res.assets?.[0]);
    });

  const pickLibrary = () =>
    handlePick(async () => {
      const res = await launchImageLibrary({ mediaType: 'photo', selectionLimit: 1 });
      return assetToRaw(res.assets?.[0]);
    });

  const pickDocument = () =>
    handlePick(async () => {
      const res = await DocumentPicker.pickSingle({
        type: [types.pdf, types.images],
        copyTo: 'cachesDirectory',
      });
      return {
        uri: res.fileCopyUri ?? res.uri,
        name: res.name,
        type: res.type,
        size: res.size,
      };
    });

  const showPicker = () => {
    if (disabled) return;
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          options: ['Cancel', 'Take photo', 'Choose photo', 'Choose document'],
          cancelButtonIndex: 0,
        },
        idx => {
          if (idx === 1) pickCamera();
          else if (idx === 2) pickLibrary();
          else if (idx === 3) pickDocument();
        },
      );
    } else {
      setAndroidSheet(true);
    }
  };

  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.label}>File</Text>
      <TouchableOpacity
        onPress={showPicker}
        style={[styles.row, disabled && { opacity: 0.5 }]}
        activeOpacity={0.7}
        disabled={disabled}
      >
        <Text style={[styles.value, !value && styles.placeholder]} numberOfLines={1}>
          {value ? value.name : 'Choose file'}
        </Text>
        {value ? (
          <View style={styles.rightActions}>
            <Text style={styles.sizeHint}>{formatSize(value.sizeBytes)}</Text>
            <TouchableOpacity
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              onPress={e => {
                e.stopPropagation?.();
                showPicker();
              }}
            >
              <Text style={styles.changeLink}>Change</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <Text style={styles.chevron}>›</Text>
        )}
      </TouchableOpacity>

      <Modal
        visible={androidSheet}
        transparent
        animationType="fade"
        onRequestClose={() => setAndroidSheet(false)}
      >
        <Pressable style={styles.overlay} onPress={() => setAndroidSheet(false)}>
          <Pressable style={styles.sheet} onPress={() => {}}>
            <SheetBtn label="Take photo" onPress={() => { setAndroidSheet(false); pickCamera(); }} />
            <SheetBtn label="Choose photo" onPress={() => { setAndroidSheet(false); pickLibrary(); }} />
            <SheetBtn label="Choose document" onPress={() => { setAndroidSheet(false); pickDocument(); }} />
            <SheetBtn label="Cancel" onPress={() => setAndroidSheet(false)} muted />
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

function SheetBtn({
  label,
  onPress,
  muted,
}: { label: string; onPress: () => void; muted?: boolean }) {
  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.7} style={styles.sheetBtn}>
      <Text style={[styles.sheetBtnText, muted && { color: Colors.TEXT_SECONDARY }]}>{label}</Text>
    </TouchableOpacity>
  );
}

function assetToRaw(asset: Asset | undefined) {
  if (!asset?.uri) return null;
  return {
    uri: asset.uri,
    name: asset.fileName ?? 'photo.jpg',
    type: asset.type,
    size: asset.fileSize,
    fileName: asset.fileName,
    fileSize: asset.fileSize,
    mime: asset.type,
  };
}

const styles = StyleSheet.create({
  label: { color: Colors.TEXT_SECONDARY, fontSize: 12, fontWeight: '600' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 0.5,
    borderColor: Colors.BORDER_DEFAULT,
    borderRadius: Radii.TILE,
    backgroundColor: Colors.BG_PRIMARY,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 10,
  },
  value: { flex: 1, color: Colors.TEXT_WHITE, fontSize: 15 },
  placeholder: { color: Colors.TEXT_TERTIARY },
  rightActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  sizeHint: { color: Colors.TEXT_SECONDARY, fontSize: 12 },
  changeLink: { color: Colors.BLUE, fontSize: 13, fontWeight: '600' },
  chevron: { color: Colors.TEXT_TERTIARY, fontSize: 20 },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: Colors.BG_CARD,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 12,
    gap: 6,
  },
  sheetBtn: { paddingVertical: 14, alignItems: 'center' },
  sheetBtnText: { color: Colors.TEXT_WHITE, fontSize: 16, fontWeight: '500' },
});
