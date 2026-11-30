import { loadArabicFont, normalizeArabicFont, type BundledArabicFont } from '@/lib/arabic-fonts';
import { cyrillicToArabic } from '@/lib/converter/cyrillic-arabic';
import {
  DEFAULT_SETTINGS,
  loadSettings,
  parseExcludedDomains,
  saveSettings,
  type Settings,
} from '@/lib/settings';
import { browser } from 'wxt/browser';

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
  $('title').textContent = i18n('optionsTitle');
  $('intro').textContent = i18n('optionsIntro');
  $('arabicLegend').textContent = i18n('scriptArabic');
  $('arabicFontLabel').textContent = i18n('optionsArabicFont');
  $('fontSans').textContent = i18n('optionFontSans');
  $('fontNaskh').textContent = i18n('optionFontNaskh');
  $('fontKufi').textContent = i18n('optionFontKufi');
  $('fontSystem').textContent = i18n('optionFontSystem');
  $('arabicPreviewLabel').textContent = i18n('optionsArabicPreview');
  $('latinLegend').textContent = i18n('optionsLatinVariant');
  $('latinHelp').textContent = i18n('optionsLatinHelp');
  $('collapseIyyLabel').textContent = i18n('optionsCollapseIyy');
  $('collapseIyyHelp').textContent = i18n('optionsCollapseIyyHelp');
  $('collapseHhLabel').textContent = i18n('optionsCollapseHh');
  $('collapseHhHelp').textContent = i18n('optionsCollapseHhHelp');
  $('loanwordLabel').textContent = i18n('optionsLoanwordPolicy');
  $('loanTranslitOpt').textContent = i18n('optionsLoanwordTransliterate');
  $('loanDropOpt').textContent = i18n('optionsLoanwordDrop');
  $('exclusionLegend').textContent = i18n('optionsExclusionList');
  $('exclusionLabel').textContent = i18n('optionsExclusionList');
  $('exclusionHelp').textContent = i18n('optionsExclusionHelp');
  $('save').textContent = i18n('optionsSave');
}

function applyToForm(settings: Settings): void {
  $<HTMLSelectElement>('arabicFont').value = settings.arabicFont;
  $<HTMLInputElement>('collapseIyy').checked = settings.collapseIyy;
  $<HTMLInputElement>('collapseHh').checked = settings.collapseHh;
  $<HTMLSelectElement>('loanwordPolicy').value = settings.loanwordPolicy;
  $<HTMLTextAreaElement>('excludedDomains').value = settings.excludedDomains.join('\n');
}

function formFingerprint(): string {
  return JSON.stringify({
    arabicFont: $<HTMLSelectElement>('arabicFont').value,
    collapseIyy: $<HTMLInputElement>('collapseIyy').checked,
    collapseHh: $<HTMLInputElement>('collapseHh').checked,
    loanwordPolicy: $<HTMLSelectElement>('loanwordPolicy').value,
    excludedDomains: $<HTMLTextAreaElement>('excludedDomains')
      .value.split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean),
  });
}

async function readBundledFont(font: BundledArabicFont): Promise<ArrayBuffer> {
  const response = await fetch(browser.runtime.getURL(`/fonts/${font}.woff2`));
  if (!response.ok) throw new Error('Bundled Arabic font unavailable');
  return response.arrayBuffer();
}

document.addEventListener('DOMContentLoaded', () => {
  localize();

  const form = $<HTMLFormElement>('settingsForm');
  const saveButton = $<HTMLButtonElement>('save');
  const status = $('status');
  const domainsInput = $<HTMLTextAreaElement>('excludedDomains');
  const domainError = $('domainError');
  const arabicFontSelect = $<HTMLSelectElement>('arabicFont');
  const arabicPreview = $('arabicPreview');
  let busy = true;
  let savedFingerprint = '';
  let statusTimer: number | undefined;

  arabicPreview.textContent = cyrillicToArabic('Өз тіліңді құрметте. Қазақша жазып көр!');

  const updateFontPreview = async () => {
    const font = normalizeArabicFont(arabicFontSelect.value);
    const family = await loadArabicFont(font, readBundledFont);
    if (arabicFontSelect.value === font) {
      arabicPreview.style.fontFamily = family ? `"${family}", serif` : '';
    }
  };
  arabicFontSelect.addEventListener('change', () => void updateFontPreview());

  const setStatus = (
    text: string,
    kind: 'neutral' | 'success' | 'error' = 'neutral',
    clearAfter?: number
  ) => {
    if (statusTimer !== undefined) window.clearTimeout(statusTimer);
    statusTimer = undefined;
    status.textContent = text;
    status.dataset.kind = kind;
    if (clearAfter) {
      statusTimer = window.setTimeout(() => {
        status.textContent = '';
        status.dataset.kind = 'neutral';
        statusTimer = undefined;
      }, clearAfter);
    }
  };

  const setBusy = (value: boolean) => {
    busy = value;
    form.setAttribute('aria-busy', String(value));
    for (const control of Array.from(form.elements)) {
      if (
        control instanceof HTMLInputElement ||
        control instanceof HTMLSelectElement ||
        control instanceof HTMLTextAreaElement
      ) {
        control.disabled = value;
      }
    }
    saveButton.disabled = value || formFingerprint() === savedFingerprint;
  };

  const updateDirtyState = () => {
    if (busy) return;
    saveButton.disabled = formFingerprint() === savedFingerprint;
    setStatus('');
  };

  form.addEventListener('input', updateDirtyState);
  form.addEventListener('change', updateDirtyState);
  domainsInput.addEventListener('input', () => {
    domainsInput.removeAttribute('aria-invalid');
    domainError.textContent = '';
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (busy || saveButton.disabled) return;

    const parsed = parseExcludedDomains(domainsInput.value);
    if (parsed.invalid.length > 0) {
      const message = i18n('optionsInvalidDomains', parsed.invalid.slice(0, 3).join(', '));
      domainsInput.setAttribute('aria-invalid', 'true');
      domainError.textContent = message;
      setStatus('');
      domainsInput.focus();
      return;
    }

    const settings: Settings = {
      arabicFont: normalizeArabicFont(arabicFontSelect.value),
      collapseIyy: $<HTMLInputElement>('collapseIyy').checked,
      collapseHh: $<HTMLInputElement>('collapseHh').checked,
      loanwordPolicy: $<HTMLSelectElement>('loanwordPolicy').value as Settings['loanwordPolicy'],
      excludedDomains: parsed.domains,
    };

    setBusy(true);
    saveButton.textContent = i18n('optionsSaving');
    setStatus(i18n('optionsSaving'));
    void saveSettings(settings)
      .then(() => {
        applyToForm(settings);
        savedFingerprint = formFingerprint();
        setStatus(i18n('optionsSaved'), 'success', 2200);
      })
      .catch(() => {
        setStatus(i18n('optionsSaveFailed'), 'error');
      })
      .finally(() => {
        saveButton.textContent = i18n('optionsSave');
        setBusy(false);
      });
  });

  document.addEventListener('keydown', (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
      event.preventDefault();
      form.requestSubmit();
    }
  });

  setBusy(true);
  setStatus(i18n('optionsLoading'));
  void loadSettings()
    .then((settings) => {
      applyToForm({ ...DEFAULT_SETTINGS, ...settings });
      savedFingerprint = formFingerprint();
      setStatus('');
    })
    .catch(() => {
      applyToForm(DEFAULT_SETTINGS);
      savedFingerprint = formFingerprint();
      setStatus(i18n('optionsLoadFailed'), 'error');
    })
    .finally(() => {
      setBusy(false);
      void updateFontPreview();
    });
});
