export type ReadableStorage = Pick<Storage, 'getItem'>;
export type WritableStorage = Pick<Storage, 'setItem'>;
export type SafeStorage = Pick<Storage, 'getItem' | 'setItem'>;

export function isQuotaExceededError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const name = (err as { name?: unknown }).name;
  return name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED';
}

function resolveDefaultStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export function safeGetItem(key: string, storage?: ReadableStorage | null): string | null {
  const target = storage === undefined ? resolveDefaultStorage() : storage;
  if (!target) return null;
  try {
    return target.getItem(key);
  } catch {
    return null;
  }
}

export function safeSetItem(
  key: string,
  value: string,
  options?: {
    storage?: WritableStorage | null;
    onQuotaExceeded?: (err: unknown) => void;
  },
): boolean {
  const target = options?.storage === undefined ? resolveDefaultStorage() : options.storage;
  if (!target) return false;
  try {
    target.setItem(key, value);
    return true;
  } catch (err) {
    if (isQuotaExceededError(err)) {
      if (options?.onQuotaExceeded) {
        options.onQuotaExceeded(err);
      } else {
        console.error(`Storage quota exceeded while writing "${key}".`, err);
      }
    } else {
      console.error(`Failed to write "${key}" to storage.`, err);
    }
    return false;
  }
}
