import { Platform } from 'react-native';

export interface RawPickedFile {
  uri: string;
  name?: string | null;
  fileName?: string | null;
  type?: string | null;
  mime?: string | null;
  size?: number | null;
  fileSize?: number | null;
}

export interface PreparedFile {
  uri: string;
  name: string;
  mime: string;
  sizeBytes: number;
}

export class FileValidationError extends Error {
  code: 'too_large' | 'unsupported_type' | 'missing_uri' | 'transcode_failed';
  constructor(code: FileValidationError['code'], message: string) {
    super(message);
    this.code = code;
  }
}

const MAX_SIZE_BYTES = 25 * 1024 * 1024;
const ACCEPT_LIST = new Set([
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
]);
const HEIC_MIMES = new Set(['image/heic', 'image/heif']);

function extensionOf(name: string): string {
  const idx = name.lastIndexOf('.');
  return idx >= 0 ? name.slice(idx + 1).toLowerCase() : '';
}

function basenameOf(uri: string): string {
  const q = uri.indexOf('?');
  const clean = q >= 0 ? uri.slice(0, q) : uri;
  const slash = clean.lastIndexOf('/');
  return slash >= 0 ? clean.slice(slash + 1) : clean;
}

/**
 * Single entry point for every picker result (document picker, image picker,
 * camera). Runs the file-prep pipeline in order: field-name unification →
 * mime normalization → HEIC transcode → EXIF strip → size check → mime
 * accept list. Throws FileValidationError for rejections.
 */
export async function prepareUploadFile(raw: RawPickedFile): Promise<PreparedFile> {
  if (!raw?.uri) {
    throw new FileValidationError('missing_uri', 'No file selected.');
  }

  // 1. Field-name unification
  let name = (raw.name || raw.fileName || basenameOf(raw.uri) || 'upload').toString();
  try { name = decodeURIComponent(name); } catch {}
  let mime = (raw.mime || raw.type || '').toString();
  let sizeBytes = typeof raw.size === 'number' && raw.size >= 0
    ? raw.size
    : typeof raw.fileSize === 'number' && raw.fileSize >= 0
    ? raw.fileSize
    : 0;

  // 2. Mime normalization
  mime = mime.toLowerCase();
  if (!mime) {
    const ext = extensionOf(name);
    if (ext === 'pdf') mime = 'application/pdf';
    else if (ext === 'jpg' || ext === 'jpeg') mime = 'image/jpeg';
    else if (ext === 'png') mime = 'image/png';
    else if (ext === 'webp') mime = 'image/webp';
    else if (ext === 'gif') mime = 'image/gif';
    else if (ext === 'heic') mime = 'image/heic';
    else if (ext === 'heif') mime = 'image/heif';
  }

  // 3. HEIC transcode
  const ext = extensionOf(name);
  const isHeic = HEIC_MIMES.has(mime) || ext === 'heic' || ext === 'heif';
  let uri = raw.uri;
  if (isHeic) {
    try {
      const transcoded = await transcodeHeicToJpeg(uri);
      uri = transcoded.uri;
      sizeBytes = transcoded.sizeBytes;
      mime = 'image/jpeg';
      // Replace .heic/.heif suffix with .jpg
      name = name.replace(/\.(heic|heif)$/i, '.jpg');
      if (!/\.jpe?g$/i.test(name)) name = `${name}.jpg`;
    } catch (e: any) {
      throw new FileValidationError(
        'transcode_failed',
        e?.message || 'Could not convert HEIC photo.',
      );
    }
  } else if (mime.startsWith('image/')) {
    // 4. EXIF strip for non-HEIC images — best effort. react-native-image-resizer
    // strips EXIF when it re-encodes. Skip on pdf/unsupported.
    try {
      const stripped = await stripExifFromImage(uri, mime);
      if (stripped) {
        uri = stripped.uri;
        sizeBytes = stripped.sizeBytes;
      }
    } catch {
      // Non-fatal — fall through with original bytes.
    }
  }

  // 5. Size check (last, so HEIC is compared post-transcode)
  if (sizeBytes > MAX_SIZE_BYTES) {
    throw new FileValidationError('too_large', 'File too large — max 25 MB.');
  }

  // 6. Mime accept list
  if (!ACCEPT_LIST.has(mime)) {
    throw new FileValidationError('unsupported_type', 'Unsupported file type.');
  }

  return { uri, name, mime, sizeBytes };
}

// ---------- transcode helpers ----------

type ResizerModule = {
  createResizedImage: (
    uri: string,
    maxWidth: number,
    maxHeight: number,
    format: 'JPEG' | 'PNG' | 'WEBP',
    quality: number,
    rotation?: number,
    outputPath?: string | null,
    keepMeta?: boolean,
  ) => Promise<{ uri: string; size: number; path: string; name: string; width: number; height: number }>;
};

function loadImageResizer(): ResizerModule | null {
  try {
    // Deferred require so missing native module doesn't crash at import time
    // (e.g., if the pod isn't linked yet in dev).
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const mod = require('react-native-image-resizer');
    return (mod?.default ?? mod) as ResizerModule;
  } catch {
    return null;
  }
}

async function transcodeHeicToJpeg(uri: string): Promise<{ uri: string; sizeBytes: number }> {
  const resizer = loadImageResizer();
  if (!resizer) {
    throw new Error(
      'Image conversion module is not installed. Run: yarn add react-native-image-resizer && pod install.',
    );
  }
  // Cap dimensions generously — lab photos don't benefit from >4096px.
  const out = await resizer.createResizedImage(
    uri,
    4096,
    4096,
    'JPEG',
    85,
    0,
    null,
    false, // keepMeta=false → strips EXIF during the re-encode
  );
  // On iOS the returned uri usually lacks the `file://` prefix; normalize.
  const normalized = Platform.OS === 'ios' && !out.uri.startsWith('file://')
    ? `file://${out.uri}`
    : out.uri;
  return { uri: normalized, sizeBytes: out.size };
}

async function stripExifFromImage(
  uri: string,
  mime: string,
): Promise<{ uri: string; sizeBytes: number } | null> {
  const resizer = loadImageResizer();
  if (!resizer) return null;
  const format: 'JPEG' | 'PNG' | 'WEBP' =
    mime === 'image/png' ? 'PNG' : mime === 'image/webp' ? 'WEBP' : 'JPEG';
  const out = await resizer.createResizedImage(
    uri,
    4096,
    4096,
    format,
    92,
    0,
    null,
    false,
  );
  const normalized = Platform.OS === 'ios' && !out.uri.startsWith('file://')
    ? `file://${out.uri}`
    : out.uri;
  return { uri: normalized, sizeBytes: out.size };
}
