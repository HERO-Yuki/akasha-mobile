import { requireNativeModule } from 'expo';

export interface BookmarkResult { bookmark?: string; accessStarted?: boolean; error?: string }
export interface ResolveResult {
  uri?: string; stale?: boolean; accessStarted?: boolean; newBookmark?: string; error?: string;
}

const Native = requireNativeModule('AkashaBookmark');

export const makeBookmark = (uri: string): Promise<BookmarkResult> => Native.makeBookmark(uri);
export const resolveBookmark = (b64: string): Promise<ResolveResult> => Native.resolveBookmark(b64);

export interface ListEntry { uri: string; name: string; isDir: boolean; size: number }
export const listDirectory = (uri: string): Promise<{ entries?: ListEntry[]; accessStarted?: boolean; error?: string }> =>
  Native.listDirectory(uri);
export const materialize = (uri: string): Promise<{ size?: number; error?: string }> => Native.materialize(uri);
export const makeDirectory = (parentUri: string, name: string): Promise<{ uri?: string; error?: string }> =>
  Native.makeDirectory(parentUri, name);
export const moveItem = (srcUri: string, destDirUri: string): Promise<{ uri?: string; error?: string }> =>
  Native.moveItem(srcUri, destDirUri);
