import { requireNativeModule } from 'expo';

export interface BookmarkResult { bookmark?: string; accessStarted?: boolean; error?: string }
export interface ResolveResult {
  uri?: string; stale?: boolean; accessStarted?: boolean; newBookmark?: string; error?: string;
}

const Native = requireNativeModule('AkashaBookmark');

export const makeBookmark = (uri: string): Promise<BookmarkResult> => Native.makeBookmark(uri);
export const resolveBookmark = (b64: string): Promise<ResolveResult> => Native.resolveBookmark(b64);
