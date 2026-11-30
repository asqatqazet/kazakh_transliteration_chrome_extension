// @vitest-environment happy-dom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { showModal, type ModalLabels } from '@/lib/ui/modal';

const labels: ModalLabels = {
  title: 'Converted text',
  close: 'Close result',
  copy: 'Copy result',
  copied: 'Copied',
  copyFailed: 'Copy failed',
};

describe('showModal', () => {
  let roots: ShadowRoot[];

  beforeEach(() => {
    document.body.innerHTML = '';
    roots = [];
    const attachShadow = Element.prototype.attachShadow;
    vi.spyOn(Element.prototype, 'attachShadow').mockImplementation(function (
      this: Element,
      init: ShadowRootInit
    ) {
      const root = attachShadow.call(this, init);
      roots.push(root);
      return root;
    });
  });

  afterEach(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('renders untrusted text safely in a named RTL dialog and focuses Copy', () => {
    showModal('<img src=x onerror=alert(1)> Қазақ', 'rtl', labels, 'kk-Arab');
    const root = roots.at(-1)!;
    const dialog = root.querySelector('[role="dialog"]');
    const text = root.querySelector('.text');
    const copy = root.querySelector('.copy');

    expect(document.querySelectorAll('kazakh-script-helper-modal')).toHaveLength(1);
    expect(dialog?.getAttribute('aria-labelledby')).toBe('ksh-result-title');
    expect(text?.textContent).toBe('<img src=x onerror=alert(1)> Қазақ');
    expect(text?.getAttribute('dir')).toBe('rtl');
    expect(text?.getAttribute('lang')).toBe('kk-Arab');
    expect(root.querySelector('img')).toBeNull();
    expect(root.activeElement).toBe(copy);
  });

  it('uses the selected font for Arabic results and leaves LTR results alone', () => {
    const family = 'KSH Scheherazade New';
    showModal('قازاق تىلى', 'rtl', labels, 'kk-Arab', family);
    const arabicText = roots.at(-1)?.querySelector<HTMLElement>('.text');

    expect(arabicText?.style.fontFamily).toContain(family);
    expect(arabicText?.style.fontFamily).toContain('serif');

    showModal('Qazaq tili', 'ltr', labels, 'kk-Latn', family);
    const latinText = roots.at(-1)?.querySelector<HTMLElement>('.text');

    expect(latinText?.style.fontFamily).toBe('');
  });

  it('copies the result and shows feedback', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });
    showModal('Qazaq tili', 'ltr', labels);
    const root = roots.at(-1)!;

    (root.querySelector('.copy') as HTMLButtonElement).click();
    await vi.waitFor(() => {
      expect(writeText).toHaveBeenCalledWith('Qazaq tili');
      expect(root.querySelector('.copy')?.textContent).toBe('Copied');
    });
    expect(root.querySelector('[role="status"]')?.textContent).toBe('Copied');
  });

  it('closes on Escape and restores the previous focus', () => {
    const trigger = document.createElement('button');
    document.body.appendChild(trigger);
    trigger.focus();
    expect(document.activeElement).toBe(trigger);
    const restoreFocus = vi.spyOn(trigger, 'focus');
    showModal('Result', 'ltr', labels);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

    expect(document.querySelector('kazakh-script-helper-modal')).toBeNull();
    expect(restoreFocus).toHaveBeenCalledWith({ preventScroll: true });
  });

  it('tears down the prior dialog before opening another one', () => {
    const removeListener = vi.spyOn(document, 'removeEventListener');
    showModal('First', 'ltr', labels);
    showModal('Second', 'ltr', labels);

    expect(document.querySelectorAll('kazakh-script-helper-modal')).toHaveLength(1);
    expect(roots.at(-1)?.querySelector('.text')?.textContent).toBe('Second');
    expect(removeListener).toHaveBeenCalledWith('keydown', expect.any(Function));
  });
});
