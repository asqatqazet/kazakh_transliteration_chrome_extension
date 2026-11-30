import { beforeEach, describe, expect, it, vi } from 'vitest';

const storage = vi.hoisted(() => ({
  sync: {
    get: vi.fn(),
    set: vi.fn(),
  },
  local: {
    get: vi.fn(),
    set: vi.fn(),
    remove: vi.fn(),
  },
}));

vi.mock('wxt/browser', () => ({ browser: { storage } }));

import { DEFAULT_SETTINGS, loadSettings, saveSettings, type Settings } from '@/lib/settings';

const custom: Settings = {
  arabicFont: 'scheherazade-new',
  collapseIyy: false,
  collapseHh: false,
  loanwordPolicy: 'drop',
  excludedDomains: ['example.com'],
};

describe('settings persistence', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    storage.local.get.mockResolvedValue({});
    storage.sync.get.mockResolvedValue({});
    storage.sync.set.mockResolvedValue(undefined);
    storage.local.set.mockResolvedValue(undefined);
    storage.local.remove.mockResolvedValue(undefined);
  });

  it('loads synced settings and merges missing defaults', async () => {
    storage.sync.get.mockResolvedValue({ settings: { collapseIyy: false } });

    await expect(loadSettings()).resolves.toEqual({
      ...DEFAULT_SETTINGS,
      arabicFont: 'noto-sans-arabic',
      collapseIyy: false,
    });
  });

  it('uses the default font for an unsupported saved choice', async () => {
    storage.sync.get.mockResolvedValue({
      settings: { ...custom, arabicFont: 'unsupported-font' },
    });

    await expect(loadSettings()).resolves.toEqual({
      ...custom,
      arabicFont: DEFAULT_SETTINGS.arabicFont,
    });
  });

  it('prefers a marked local fallback over stale sync settings', async () => {
    storage.local.get.mockResolvedValue({
      settings: custom,
      settingsUseLocalFallback: true,
    });
    storage.sync.get.mockResolvedValue({ settings: DEFAULT_SETTINGS });

    await expect(loadSettings()).resolves.toEqual(custom);
    expect(storage.sync.get).not.toHaveBeenCalled();
  });

  it('migrates an unmarked local fallback from an earlier release', async () => {
    storage.local.get.mockResolvedValue({ settings: custom });
    storage.sync.get.mockResolvedValue({ settings: DEFAULT_SETTINGS });

    await expect(loadSettings()).resolves.toEqual(custom);
    expect(storage.sync.get).not.toHaveBeenCalled();
  });

  it('returns defaults when neither storage area is available', async () => {
    storage.local.get.mockRejectedValue(new Error('local unavailable'));
    storage.sync.get.mockRejectedValue(new Error('sync unavailable'));

    await expect(loadSettings()).resolves.toEqual(DEFAULT_SETTINGS);
  });

  it('marks a local fallback when a sync write fails', async () => {
    storage.sync.set.mockRejectedValue(new Error('quota exceeded'));

    await saveSettings(custom);

    expect(storage.local.set).toHaveBeenCalledWith({
      settings: custom,
      settingsUseLocalFallback: true,
    });
  });

  it('clears an obsolete fallback after a successful sync write', async () => {
    await saveSettings(custom);

    expect(storage.sync.set).toHaveBeenCalledWith({ settings: custom });
    expect(storage.local.remove).toHaveBeenCalledWith(['settings', 'settingsUseLocalFallback']);
  });
});
