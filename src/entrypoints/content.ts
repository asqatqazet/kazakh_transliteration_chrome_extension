import { loadArabicFont, type BundledArabicFont } from '@/lib/arabic-fonts';
import { convert, type Script } from '@/lib/converter';
import type { ArabicFontRequest, RuntimeMessage, RuntimeResponse } from '@/lib/messages';
import { convertPage } from '@/lib/page-walker';
import { isDomainExcluded, loadSettings } from '@/lib/settings';
import { showModal } from '@/lib/ui/modal';
import { browser, type Browser } from 'wxt/browser';

export default defineContentScript({
  matches: ['<all_urls>'],
  main(ctx) {
    const onMessage = (
      message: RuntimeMessage,
      _sender: Browser.runtime.MessageSender,
      sendResponse: (response: RuntimeResponse) => void
    ) => {
      handle(message)
        .then(sendResponse)
        .catch((err: unknown) => {
          sendResponse({ ok: false, error: err instanceof Error ? err.message : String(err) });
        });
      return true; // async response
    };

    browser.runtime.onMessage.addListener(onMessage);
    ctx.addEventListener(window, 'wxt:locationchange', (event) => {
      const oldUrl = new URL(event.oldUrl);
      const newUrl = new URL(event.newUrl);
      oldUrl.hash = '';
      newUrl.hash = '';
      if (oldUrl.href !== newUrl.href) resetActiveUi();
    });
    ctx.onInvalidated(() => {
      resetActiveUi();
      try {
        browser.runtime.onMessage.removeListener(onMessage);
      } catch {
        // The extension runtime may already be unavailable during disable/update.
      }
    });
  },
});

let restorePage: (() => void) | null = null;
let closeModal: (() => void) | null = null;
let pageRevision = 0;

function resetActiveUi(): void {
  pageRevision += 1;
  restorePage?.();
  restorePage = null;
  closeModal?.();
  closeModal = null;
}

async function readBundledFont(font: BundledArabicFont): Promise<ArrayBuffer> {
  const request: ArabicFontRequest = { type: 'get-arabic-font', font };
  const data: unknown = await browser.runtime.sendMessage(request);
  if (typeof data !== 'string') throw new Error('Bundled Arabic font unavailable');
  return Uint8Array.from(atob(data), (char) => char.charCodeAt(0)).buffer;
}

async function handle(message: RuntimeMessage): Promise<RuntimeResponse> {
  if (message.type === 'get-page-state') {
    return { ok: true, pageConverted: restorePage !== null };
  }

  if (message.type === 'restore-page') {
    restorePage?.();
    restorePage = null;
    return { ok: true, pageConverted: false };
  }

  const revision = pageRevision;
  const settings = await loadSettings();

  if (isDomainExcluded(window.location.hostname, settings.excludedDomains)) {
    return { ok: false, error: 'domain-excluded' };
  }

  const opts = {
    collapseIyy: settings.collapseIyy,
    collapseHh: settings.collapseHh,
    loanwordPolicy: settings.loanwordPolicy,
  };

  if (message.type === 'convert-selection' || message.type === 'popup-convert-selection') {
    const text =
      message.type === 'convert-selection'
        ? message.selectionText
        : (window.getSelection()?.toString() ?? '');
    if (!text.trim()) return { ok: false, error: 'no-selection' };
    const arabicFont =
      message.to === 'Arabic'
        ? await loadArabicFont(settings.arabicFont, readBundledFont)
        : undefined;
    if (revision !== pageRevision) return { ok: false, error: 'page-unavailable' };
    const converted = convert(text, message.to, message.from, opts);
    closeModal = showModal(
      converted,
      message.to === 'Arabic' ? 'rtl' : 'ltr',
      modalLabels(),
      languageFor(message.to),
      arabicFont
    );
    return { ok: true };
  }

  if (message.type === 'convert-page') {
    const arabicFont =
      message.to === 'Arabic'
        ? await loadArabicFont(settings.arabicFont, readBundledFont)
        : undefined;
    if (revision !== pageRevision) return { ok: false, error: 'page-unavailable' };
    if (restorePage) return { ok: false, error: 'page-already-converted' };
    const result = convertPage(message.to, message.from, opts, arabicFont);
    restorePage = result.stats.changed > 0 ? result.restore : null;
    return { ok: true, stats: result.stats, pageConverted: restorePage !== null };
  }

  return { ok: false, error: 'unknown-message-type' };
}

function modalLabels() {
  return {
    title: browser.i18n.getMessage('resultTitle'),
    close: browser.i18n.getMessage('resultClose'),
    copy: browser.i18n.getMessage('resultCopy'),
    copied: browser.i18n.getMessage('resultCopied'),
    copyFailed: browser.i18n.getMessage('resultCopyFailed'),
  };
}

function languageFor(script: Script): string {
  if (script === 'Arabic') return 'kk-Arab';
  if (script === 'Latin') return 'kk-Latn';
  return 'kk-Cyrl';
}
