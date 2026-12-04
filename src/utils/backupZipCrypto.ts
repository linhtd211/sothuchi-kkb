import JSZip from 'jszip';
import { DEFAULT_SETTINGS, SYSTEM_STAFF_DUES_CATEGORY_ID, DEFAULT_CATEGORIES } from '../db/fundDb';
import { FundData } from '../types/fund';
import { formatDateVN, formatPaymentMethod, getTodayISO } from './format';

export interface BackupManifest {
  app: string;
  version: number;
  exportedAt: string;
  encrypted: boolean;
  departmentName: string;
  counts: {
    transactions: number;
    staff: number;
    contributions: number;
    budgets: number;
    categories: number;
  };
}

interface EncryptedEnvelope {
  version: number;
  alg: 'AES-256-GCM';
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  salt: string;
  iv: string;
  ciphertext: string;
}

const PBKDF2_ITERATIONS = 200_000;

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function assertWebCryptoAvailable() {
  if (typeof window === 'undefined' || !window.crypto?.subtle) {
    throw new Error('Trình duyệt hiện tại không hỗ trợ Web Crypto API trong ngữ cảnh này.');
  }
}

async function deriveAesKey(
  passphrase: string,
  salt: Uint8Array,
  iterations: number
): Promise<CryptoKey> {
  assertWebCryptoAvailable();
  const encoder = new TextEncoder();
  const keyMaterial = await window.crypto.subtle.importKey(
    'raw',
    encoder.encode(passphrase),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );

  return window.crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptPayload(
  plaintextJson: string,
  passphrase: string
): Promise<EncryptedEnvelope> {
  assertWebCryptoAvailable();
  const salt = window.crypto.getRandomValues(new Uint8Array(16));
  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(passphrase, salt, PBKDF2_ITERATIONS);
  const encoded = new TextEncoder().encode(plaintextJson);

  const encryptedBuf = await window.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    encoded
  );

  return {
    version: 1,
    alg: 'AES-256-GCM',
    kdf: 'PBKDF2-SHA256',
    iterations: PBKDF2_ITERATIONS,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(encryptedBuf)),
  };
}

export async function decryptPayload(
  envelope: EncryptedEnvelope,
  passphrase: string
): Promise<string> {
  assertWebCryptoAvailable();
  const salt = base64ToBytes(envelope.salt);
  const iv = base64ToBytes(envelope.iv);
  const ciphertext = base64ToBytes(envelope.ciphertext);
  const iterations = envelope.iterations || PBKDF2_ITERATIONS;

  const key = await deriveAesKey(passphrase, salt, iterations);

  try {
    const decryptedBuf = await window.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv as BufferSource },
      key,
      ciphertext as BufferSource
    );
    return new TextDecoder().decode(decryptedBuf);
  } catch {
    throw new Error('Mật khẩu giải mã không chính xác hoặc tệp sao lưu đã bị thay đổi.');
  }
}

export function validateFundData(raw: unknown): FundData {
  const parsed = raw as Partial<FundData>;
  if (
    !parsed ||
    typeof parsed !== 'object' ||
    !Array.isArray(parsed.transactions) ||
    !Array.isArray(parsed.categories) ||
    !Array.isArray(parsed.staff)
  ) {
    throw new Error('Tệp sao lưu không đúng cấu trúc dữ liệu Quỹ Khoa Khám Bệnh.');
  }

  const hasSystemCat = parsed.categories.some((c) => c.id === SYSTEM_STAFF_DUES_CATEGORY_ID);
  const systemDuesCat = DEFAULT_CATEGORIES.find(
    (c) => c.id === SYSTEM_STAFF_DUES_CATEGORY_ID
  )!;
  const categories = hasSystemCat
    ? parsed.categories
    : [{ ...systemDuesCat }, ...parsed.categories];

  return {
    version: 2,
    settings: {
      ...DEFAULT_SETTINGS,
      ...(parsed.settings || {}),
    },
    categories,
    transactions: parsed.transactions,
    staff: parsed.staff,
    contributions: Array.isArray(parsed.contributions) ? parsed.contributions : [],
    budgets: Array.isArray(parsed.budgets) ? parsed.budgets : [],
  };
}

function buildCsvSummary(data: FundData): string {
  const catMap = new Map(data.categories.map((c) => [c.id, c.name]));
  const escapeCsv = (val: string) => `"${val.replace(/"/g, '""')}"`;
  const lines = [
    ['Ngày', 'Loại', 'Danh mục', 'Diễn giải', 'Người nộp/nhận', 'Hình thức', 'Số tiền (VNĐ)'].join(','),
    ...[...data.transactions]
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((tx) =>
        [
          formatDateVN(tx.date),
          tx.type === 'income' ? 'Thu' : 'Chi',
          escapeCsv(catMap.get(tx.categoryId) || 'Khác'),
          escapeCsv(tx.note),
          escapeCsv(tx.person || ''),
          formatPaymentMethod(tx.paymentMethod),
          String(tx.amount),
        ].join(',')
      ),
  ];
  return '\uFEFF' + lines.join('\r\n');
}

export async function exportBackupZip(
  data: FundData,
  passphrase?: string
): Promise<string> {
  const zip = new JSZip();
  const isEncrypted = Boolean(passphrase && passphrase.trim().length > 0);

  const manifest: BackupManifest = {
    app: 'QuyKhoaKhamBenh',
    version: 2,
    exportedAt: new Date().toISOString(),
    encrypted: isEncrypted,
    departmentName: data.settings.departmentName,
    counts: {
      transactions: data.transactions.length,
      staff: data.staff.length,
      contributions: data.contributions.length,
      budgets: data.budgets.length,
      categories: data.categories.length,
    },
  };

  zip.file('manifest.json', JSON.stringify(manifest, null, 2));

  if (isEncrypted && passphrase) {
    const envelope = await encryptPayload(JSON.stringify(data), passphrase);
    zip.file('fund-data.enc.json', JSON.stringify(envelope, null, 2));
    zip.file(
      'README.txt',
      `Tệp sao lưu Quỹ ${data.settings.departmentName} đã được mã hóa AES-256-GCM (PBKDF2-SHA256) bằng Web Crypto API.\nVui lòng dùng tính năng "Khôi phục từ tệp ZIP" trong ứng dụng và nhập đúng mật khẩu đã đặt.`
    );
  } else {
    zip.file('fund-data.json', JSON.stringify(data, null, 2));
    zip.file('so-thu-chi.csv', buildCsvSummary(data));
  }

  const blob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });

  const suffix = isEncrypted ? '_mahoa' : '';
  const fileName = `Sao_luu_quy_KKB_${getTodayISO()}${suffix}.zip`;

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);

  return fileName;
}

export type InspectBackupResult =
  | { status: 'ready'; data: FundData; encrypted: boolean }
  | { status: 'needs-passphrase'; file: File; manifest?: BackupManifest }
  | { status: 'error'; message: string };

export async function inspectBackupFile(file: File): Promise<InspectBackupResult> {
  try {
    const lowerName = file.name.toLowerCase();
    if (lowerName.endsWith('.json')) {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const data = validateFundData(parsed);
      return { status: 'ready', data, encrypted: false };
    }

    const zip = await JSZip.loadAsync(file);
    let manifest: BackupManifest | undefined;
    const manifestEntry = zip.file('manifest.json');
    if (manifestEntry) {
      try {
        manifest = JSON.parse(await manifestEntry.async('string')) as BackupManifest;
      } catch {
        manifest = undefined;
      }
    }

    const encryptedEntry = zip.file('fund-data.enc.json');
    if (encryptedEntry) {
      return { status: 'needs-passphrase', file, manifest };
    }

    const plainEntry = zip.file('fund-data.json');
    if (plainEntry) {
      const jsonText = await plainEntry.async('string');
      const data = validateFundData(JSON.parse(jsonText));
      return { status: 'ready', data, encrypted: false };
    }

    return {
      status: 'error',
      message: 'Tệp ZIP không chứa dữ liệu sao lưu hợp lệ của Quỹ Khoa Khám Bệnh.',
    };
  } catch (err) {
    return {
      status: 'error',
      message:
        err instanceof Error
          ? err.message
          : 'Không thể đọc tệp sao lưu. Vui lòng kiểm tra định dạng .zip hoặc .json.',
    };
  }
}

export async function decryptBackupZip(
  file: File,
  passphrase: string
): Promise<{ ok: true; data: FundData } | { ok: false; message: string }> {
  try {
    const zip = await JSZip.loadAsync(file);
    const encryptedEntry = zip.file('fund-data.enc.json');
    if (!encryptedEntry) {
      return { ok: false, message: 'Không tìm thấy gói dữ liệu mã hóa trong tệp ZIP.' };
    }
    const envelope = JSON.parse(await encryptedEntry.async('string')) as EncryptedEnvelope;
    const plaintext = await decryptPayload(envelope, passphrase);
    const data = validateFundData(JSON.parse(plaintext));
    return { ok: true, data };
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error
          ? err.message
          : 'Giải mã thất bại. Vui lòng kiểm tra lại mật khẩu.',
    };
  }
}
