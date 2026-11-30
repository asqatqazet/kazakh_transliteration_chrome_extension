import { DEFAULT_ARABIC_FONT, normalizeArabicFont, type ArabicFont } from './arabic-fonts';
import type { ConvertOptions } from './converter';
import { browser } from 'wxt/browser';

export interface Settings extends Required<ConvertOptions> {
  arabicFont: ArabicFont;
  excludedDomains: string[];
}

export const DEFAULT_SETTINGS: Settings = {
  collapseIyy: true,
  collapseHh: true,
  loanwordPolicy: 'transliterate',
  arabicFont: DEFAULT_ARABIC_FONT,
  excludedDomains: [],
};

const STORAGE_KEY = 'settings';
const LOCAL_FALLBACK_KEY = 'settingsUseLocalFallback';

type StoredSettings = Partial<Settings> | undefined;

function withDefaults(stored: StoredSettings): Settings {
  return { ...DEFAULT_SETTINGS, ...stored, arabicFont: normalizeArabicFont(stored?.arabicFont) };
}

export async function loadSettings(): Promise<Settings> {
  let localSettings: StoredSettings;
  try {
    const local = await browser.storage.local.get([STORAGE_KEY, LOCAL_FALLBACK_KEY]);
    localSettings = local[STORAGE_KEY] as StoredSettings;
    // Before v2.0.1, fallback writes had no marker. Any local settings record is
    // therefore authoritative until a successful sync write removes it.
    if (localSettings) return withDefaults(localSettings);
  } catch {
    // Keep trying sync storage below.
  }

  try {
    const synced = await browser.storage.sync.get(STORAGE_KEY);
    const syncSettings = synced[STORAGE_KEY] as StoredSettings;
    if (syncSettings) return withDefaults(syncSettings);
  } catch {
    // Fall through to a locally persisted copy.
  }

  return withDefaults(localSettings);
}

export async function saveSettings(settings: Settings): Promise<void> {
  try {
    await browser.storage.sync.set({ [STORAGE_KEY]: settings });
    await browser.storage.local.remove([STORAGE_KEY, LOCAL_FALLBACK_KEY]);
  } catch {
    // Remember the fallback so a stale sync value cannot mask the local write.
    await browser.storage.local.set({
      [STORAGE_KEY]: settings,
      [LOCAL_FALLBACK_KEY]: true,
    });
  }
}

export interface ParsedDomains {
  domains: string[];
  invalid: string[];
}

export function parseExcludedDomains(value: string): ParsedDomains {
  const domains = new Set<string>();
  const invalid: string[] = [];

  for (const rawLine of value.split(/\r?\n/)) {
    const raw = rawLine.trim();
    if (!raw) continue;

    const withoutWildcard = raw.replace(/^\*\./, '').replace(/^\./, '').replace('://*.', '://');
    try {
      const url = new URL(
        /^[a-z][a-z\d+.-]*:\/\//i.test(withoutWildcard)
          ? withoutWildcard
          : `https://${withoutWildcard}`
      );
      const hostname = url.hostname.toLowerCase().replace(/\.$/, '');
      if (!hostname || url.username || url.password) throw new Error('Invalid hostname');
      domains.add(hostname);
    } catch {
      invalid.push(raw);
    }
  }

  return { domains: [...domains], invalid };
}

export function isDomainExcluded(hostname: string, excluded: string[]): boolean {
  const host = hostname.toLowerCase();
  return excluded.some((entry) => {
    const rule = entry.trim().toLowerCase();
    if (!rule) return false;
    return host === rule || host.endsWith(`.${rule}`);
  });
}
