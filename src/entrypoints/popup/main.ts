import type { Script } from '@/lib/converter';
import type { RuntimeMessage, RuntimeResponse } from '@/lib/messages';
import { browser } from 'wxt/browser';

const LAST_TARGET_KEY = 'lastTargetScript';
const SCRIPTS: Script[] = ['Cyrillic', 'Arabic', 'Latin'];

function $<T extends HTMLElement = HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`#${id} missing`);
  return el as T;
}

function i18n(
  key: Parameters<typeof browser.i18n.getMessage>[0],
  substitutions?: string | string[]
): string {
  return browser.i18n.getMessage(key, substitutions) || key;
}

function localize(): void {
  document.documentElement.lang = i18n('uiLanguage');
  $('title').textContent = i18n('popupTitle');
  $('subtitle').textContent = i18n('popupSubtitle');
  $('targetLabel').textContent = i18n('popupTargetLabel');
  $('convertSelection').textContent = i18n('popupConvertSelection');
  $('openOptions').textContent = i18n('popupOpenOptions');

  const target = $<HTMLSelectElement>('target');
  const labels: Record<Script, string> = {
    Cyrillic: i18n('scriptCyrillic'),
    Arabic: i18n('scriptArabic'),
    Latin: i18n('scriptLatin'),
  };
  for (const option of Array.from(target.options)) {
    option.textContent = labels[option.value as Script] ?? option.value;
  }
}

async function send(message: RuntimeMessage): Promise<RuntimeResponse> {
  try {
    const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
    if (tab?.id === undefined) return { ok: false, error: 'page-unavailable' };
    const response = (await browser.tabs.sendMessage(tab.id, message)) as
      | RuntimeResponse
      | undefined;
    return response ?? { ok: false, error: 'page-unavailable' };
  } catch {
    return { ok: false, error: 'page-unavailable' };
  }
}

function friendlyError(error?: string): string {
  if (error === 'no-selection') return i18n('popupNoSelection');
  if (error === 'domain-excluded') return i18n('popupDomainExcluded');
  if (error === 'page-already-converted') return i18n('popupPageAlreadyConverted');
  return i18n('popupUnavailable');
}

function restoreTarget(target: HTMLSelectElement): void {
  try {
    const saved = window.localStorage.getItem(LAST_TARGET_KEY) as Script | null;
    if (saved && SCRIPTS.includes(saved)) target.value = saved;
  } catch {
    // A blocked local store should not prevent conversion.
  }
}

document.addEventListener('DOMContentLoaded', () => {
  localize();

  const target = $<HTMLSelectElement>('target');
  const selectionButton = $<HTMLButtonElement>('convertSelection');
  const pageButton = $<HTMLButtonElement>('convertPage');
  const status = $('status');
  let busy = false;
  let available = true;
  let pageConverted = false;

  restoreTarget(target);

  const setStatus = (text: string, kind: 'neutral' | 'success' | 'error' = 'neutral') => {
    status.textContent = text;
    status.dataset.kind = kind;
  };

  const updatePageButton = () => {
    pageButton.textContent = i18n(pageConverted ? 'popupRestorePage' : 'popupConvertPage');
  };

  const updateControls = () => {
    const disabled = busy || !available;
    selectionButton.disabled = disabled;
    pageButton.disabled = disabled;
    target.disabled = disabled;
    document.body.setAttribute('aria-busy', String(busy));
  };

  const run = async (action: () => Promise<void>) => {
    if (busy || !available) return;
    busy = true;
    updateControls();
    setStatus(i18n('popupConverting'));
    try {
      await action();
    } finally {
      busy = false;
      updateControls();
    }
  };

  target.addEventListener('change', () => {
    try {
      window.localStorage.setItem(LAST_TARGET_KEY, target.value);
    } catch {
      // A blocked local store should not prevent conversion.
    }
  });

  selectionButton.addEventListener('click', () => {
    void run(async () => {
      const response = await send({
        type: 'popup-convert-selection',
        to: target.value as Script,
        from: null,
      });
      if (response.ok) {
        window.close();
      } else {
        setStatus(friendlyError(response.error), 'error');
      }
    });
  });

  pageButton.addEventListener('click', () => {
    void run(async () => {
      if (pageConverted) {
        const response = await send({ type: 'restore-page' });
        if (response.ok) {
          pageConverted = false;
          updatePageButton();
          setStatus(i18n('popupPageRestored'), 'success');
        } else {
          setStatus(friendlyError(response.error), 'error');
        }
        return;
      }

      const response = await send({
        type: 'convert-page',
        to: target.value as Script,
        from: null,
      });
      if (!response.ok || !response.stats) {
        setStatus(friendlyError(response.error), 'error');
        return;
      }

      if (response.stats.changed === 0) {
        setStatus(i18n('popupNoConvertibleText'));
        return;
      }

      pageConverted = response.pageConverted ?? true;
      updatePageButton();
      setStatus(
        i18n('popupConverted', [String(response.stats.changed), String(response.stats.visited)]),
        'success'
      );
    });
  });

  $('openOptions').addEventListener('click', () => {
    void browser.runtime
      .openOptionsPage()
      .then(() => window.close())
      .catch(() => setStatus(i18n('popupUnavailable'), 'error'));
  });

  updatePageButton();
  busy = true;
  updateControls();
  void send({ type: 'get-page-state' }).then((response) => {
    busy = false;
    if (response.ok) {
      pageConverted = response.pageConverted ?? false;
      updatePageButton();
    } else {
      available = false;
      setStatus(friendlyError(response.error), 'error');
    }
    updateControls();
  });
});
