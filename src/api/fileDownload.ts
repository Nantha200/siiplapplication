import ReactNativeBlobUtil from 'react-native-blob-util';
import { saveDocuments } from '@react-native-documents/picker';
import { ENV } from '../config/env';
import { sessionStore } from './auth';

function safeFileName(fileName: string): string {
  return fileName
    .split('')
    .map(character => character.charCodeAt(0) < 32 ? '_' : character)
    .join('')
    .replace(/[<>:"/\\|?*]/g, '_');
}

export async function downloadAuthenticatedFile(
  path: string,
  fileName: string,
  mimeType = 'application/octet-stream',
): Promise<string> {
  const token = sessionStore.getSession()?.token;
  if (!token) throw new Error('Sign in to download this document.');

  let name = safeFileName(fileName);
  if (name.includes('ReactNativeBlobUtil')) {
    name = `agreement-${Date.now()}.pdf`;
  }
  if (!/\.(pdf|png|jpe?g)$/i.test(name)) {
    if (mimeType === 'image/png') name += '.png';
    else if (mimeType === 'image/jpeg' || mimeType === 'image/jpg') name += '.jpg';
    else name += '.pdf';
  }

  const url = `${ENV.API_BASE_URL}${path}`;
  const ext = name.includes('.') ? name.split('.').pop()! : 'pdf';
  const dirs = ReactNativeBlobUtil.fs?.dirs;
  const baseDir = dirs?.DocumentDir || dirs?.CacheDir;
  const targetPath = baseDir ? `${baseDir}/${name}` : undefined;

  const configOptions: Record<string, unknown> = {
    fileCache: true,
    appendExt: ext,
    overwrite: true,
  };
  if (targetPath) {
    configOptions.path = targetPath;
  }

  const response = await ReactNativeBlobUtil.config(configOptions).fetch('GET', url, {
    Authorization: `Bearer ${token}`,
    Accept: 'application/octet-stream',
  });
  try {
    const info = response.info();
    const status = info.status;
    if (status < 200 || status >= 300) {
      throw new Error(`Document download failed (HTTP ${status}).`);
    }

    const headers = (info.headers ?? {}) as Record<string, string>;
    const headerContentType = String(
      headers['content-type'] ?? headers['Content-Type'] ?? '',
    )
      .split(';')[0]
      .trim()
      .toLowerCase();
    const headerDisposition = String(
      headers['content-disposition'] ?? headers['Content-Disposition'] ?? '',
    );
    const headerFilenameMatch = /filename\*?=(?:UTF-8'')?["']?([^"';]+)["']?/i.exec(headerDisposition);
    if (headerFilenameMatch?.[1]) {
      const cleaned = safeFileName(decodeURIComponent(headerFilenameMatch[1].trim()));
      if (cleaned && /\.(pdf|png|jpe?g)$/i.test(cleaned)) {
        name = cleaned;
      }
    }

    const effectiveMimeType =
      headerContentType && headerContentType !== 'application/octet-stream'
        ? headerContentType
        : mimeType && mimeType !== 'application/octet-stream'
          ? mimeType
          : name.endsWith('.png')
            ? 'image/png'
            : name.endsWith('.jpg') || name.endsWith('.jpeg')
              ? 'image/jpeg'
              : 'application/pdf';

    if (effectiveMimeType === 'image/png' && !name.toLowerCase().endsWith('.png')) {
      name = name.replace(/\.pdf$/i, '') + '.png';
    } else if (
      (effectiveMimeType === 'image/jpeg' || effectiveMimeType === 'image/jpg') &&
      !/\.jpe?g$/i.test(name)
    ) {
      name = name.replace(/\.pdf$/i, '') + '.jpg';
    }

    const downloadedPath = response.path();
    let exportPath = downloadedPath;
    if (targetPath && downloadedPath !== targetPath && ReactNativeBlobUtil.fs) {
      try {
        if (await ReactNativeBlobUtil.fs.exists(targetPath)) {
          await ReactNativeBlobUtil.fs.unlink(targetPath);
        }
        await ReactNativeBlobUtil.fs.cp(downloadedPath, targetPath);
        if (await ReactNativeBlobUtil.fs.exists(targetPath)) {
          exportPath = targetPath;
        }
      } catch {
        // fallback to downloadedPath if copy fails
      }
    }

    const [savedFile] = await saveDocuments({
      sourceUris: [encodeURI(`file://${exportPath}`)],
      fileName: name,
      mimeType: effectiveMimeType,
      copy: true,
    });
    if (savedFile?.error) throw new Error(savedFile.error);
    const resultName =
      savedFile?.name && !savedFile.name.includes('ReactNativeBlobUtil')
        ? savedFile.name
        : name;
    return resultName;
  } finally {
    try {
      response.flush();
    } catch {
      // ignore cleanup errors
    }
  }
}
