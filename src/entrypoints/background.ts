import type { RuntimeMessage } from '@/lib/messages';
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

export default defineBackground(() => {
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
