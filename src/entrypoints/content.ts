import { convert, type Script } from '@/lib/converter';
import type { RuntimeMessage, RuntimeResponse } from '@/lib/messages';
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

function resetActiveUi(): void {
  restorePage?.();
  restorePage = null;
  closeModal?.();
  closeModal = null;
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

  const settings = await loadSettings();

  if (isDomainExcluded(window.location.hostname, settings.excludedDomains)) {
    return { ok: false, error: 'domain-excluded' };
  }

  const opts = {
    collapseIyy: settings.collapseIyy,
    collapseHh: settings.collapseHh,
    loanwordPolicy: settings.loanwordPolicy,
  };

  if (message.type === 'convert-selection') {
    const converted = convert(message.selectionText, message.to, message.from, opts);
    closeModal = showModal(
      converted,
      message.to === 'Arabic' ? 'rtl' : 'ltr',
      modalLabels(),
      languageFor(message.to)
    );
    return { ok: true };
  }

  if (message.type === 'popup-convert-selection') {
    const text = window.getSelection()?.toString() ?? '';
    if (!text.trim()) return { ok: false, error: 'no-selection' };
    const converted = convert(text, message.to, message.from, opts);
    closeModal = showModal(
      converted,
      message.to === 'Arabic' ? 'rtl' : 'ltr',
      modalLabels(),
      languageFor(message.to)
    );
    return { ok: true };
  }

  if (message.type === 'convert-page') {
    if (restorePage) return { ok: false, error: 'page-already-converted' };
    const result = convertPage(message.to, message.from, opts);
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
