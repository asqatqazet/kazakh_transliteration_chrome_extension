import { isBundledArabicFont, type BundledArabicFont } from '@/lib/arabic-fonts';
import type { ArabicFontRequest, RuntimeMessage } from '@/lib/messages';
import { browser } from 'wxt/browser';

const MENU_TO_ARABIC = 'k-translit-to-arabic';
const MENU_TO_CYRILLIC = 'k-translit-to-cyrillic';
const MENU_TO_LATIN = 'k-translit-to-latin';

function i18n(key: Parameters<typeof browser.i18n.getMessage>[0]): string {
  return browser.i18n.getMessage(key) || key;
}

function createContextMenus(): void {
  browser.contextMenus.create({
    id: MENU_TO_ARABIC,
    title: i18n('contextMenuToArabic'),
    contexts: ['selection'],
  });
  browser.contextMenus.create({
    id: MENU_TO_CYRILLIC,
    title: i18n('contextMenuToCyrillic'),
    contexts: ['selection'],
  });
  browser.contextMenus.create({
    id: MENU_TO_LATIN,
    title: i18n('contextMenuToLatin'),
    contexts: ['selection'],
  });
}

async function readBundledFont(font: BundledArabicFont): Promise<string> {
  const response = await fetch(browser.runtime.getURL(`/fonts/${font}.woff2`));
  if (!response.ok) throw new Error('Bundled Arabic font unavailable');
  const bytes = new Uint8Array(await response.arrayBuffer());
  // Chrome runtime messages use JSON. Transfer compact base64 rather than
  // exposing the bundled fonts as web-accessible resources.
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

export default defineBackground(() => {
  browser.runtime.onMessage.addListener((message: ArabicFontRequest, _sender, sendResponse) => {
    if (message?.type !== 'get-arabic-font' || !isBundledArabicFont(message.font)) return;
    void readBundledFont(message.font).then(sendResponse, () => sendResponse(null));
    return true;
  });

  browser.runtime.onInstalled.addListener(() => {
    if (import.meta.env.FIREFOX) {
      browser.contextMenus.removeAll().then(createContextMenus).catch(console.error);
    } else {
      // Chrome did not return a Promise from removeAll until version 123.
      browser.contextMenus.removeAll(createContextMenus);
    }
  });

  browser.contextMenus.onClicked.addListener((info, tab) => {
    if (!tab?.id || !info.selectionText) return;

    const map: Record<string, RuntimeMessage> = {
      [MENU_TO_ARABIC]: {
        type: 'convert-selection',
        to: 'Arabic',
        from: null,
        selectionText: info.selectionText,
      },
      [MENU_TO_CYRILLIC]: {
        type: 'convert-selection',
        to: 'Cyrillic',
        from: null,
        selectionText: info.selectionText,
      },
      [MENU_TO_LATIN]: {
        type: 'convert-selection',
        to: 'Latin',
        from: null,
        selectionText: info.selectionText,
      },
    };

    const msg = map[info.menuItemId as string];
    if (msg) {
      browser.tabs.sendMessage(tab.id, msg).catch(() => {
        // The tab may be a privileged URL where content scripts cannot run.
      });
    }
  });
});
