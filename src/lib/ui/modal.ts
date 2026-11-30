// Closed Shadow DOM modal — immune to host page CSS, no innerHTML, no
// XSS surface. Returns a teardown function so callers can remove it.

export type Direction = 'ltr' | 'rtl';

export interface ModalLabels {
  title: string;
  close: string;
  copy: string;
  copied: string;
  copyFailed: string;
}

const DEFAULT_LABELS: ModalLabels = {
  title: 'Converted text',
  close: 'Close',
  copy: 'Copy result',
  copied: 'Copied',
  copyFailed: 'Could not copy automatically',
};

const HOST_TAG = 'kazakh-script-helper-modal';
let activeTeardown: (() => void) | null = null;

const CSS = `
:host { all: initial; color-scheme: light dark; }
*, *::before, *::after { box-sizing: border-box; }
.backdrop {
  position: fixed; inset: 0;
  background: rgba(10, 18, 30, 0.58);
  display: flex; align-items: center; justify-content: center;
  padding: 1rem;
  z-index: 2147483647;
  font: 15px/1.5 -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  animation: ksh-fade-in 120ms ease-out;
}
.dialog {
  width: min(44rem, calc(100vw - 2rem));
  max-height: min(80vh, 42rem);
  display: flex; flex-direction: column;
  background: #fff; color: #172033;
  border: 1px solid #d8dee9;
  border-radius: 0.8rem;
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.3);
  overflow: hidden;
  animation: ksh-dialog-in 150ms ease-out;
}
.header {
  display: flex; align-items: center; justify-content: space-between;
  gap: 1rem; padding: 0.85rem 1rem 0.8rem 1.2rem;
  border-bottom: 1px solid #e5e9f0;
}
.title { margin: 0; font-size: 1rem; line-height: 1.3; font-weight: 650; }
.close {
  width: 2.5rem; height: 2.5rem; flex: 0 0 auto;
  display: inline-flex; align-items: center; justify-content: center;
  background: transparent; border: 0; border-radius: 0.5rem;
  font: 1.5rem/1 sans-serif; cursor: pointer; color: #5e6878;
}
.close:hover { background: #f0f3f7; color: #172033; }
.content { min-height: 4rem; overflow: auto; padding: 1.25rem; }
.text {
  margin: 0; white-space: pre-wrap; overflow-wrap: anywhere;
  font: 1rem/1.65 ui-serif, Georgia, 'Times New Roman', serif;
  user-select: text;
}
.text[dir='rtl'] { text-align: right; font-size: 1.25rem; line-height: 1.85; }
.footer {
  min-height: 3.9rem; display: flex; align-items: center; justify-content: flex-end;
  gap: 0.75rem; padding: 0.7rem 1rem;
  border-top: 1px solid #e5e9f0; background: #f8f9fb;
}
.feedback { flex: 1; color: #526071; font-size: 0.85rem; }
.copy {
  min-height: 2.6rem; padding: 0.55rem 1rem;
  border: 1px solid #1769e0; border-radius: 0.5rem;
  background: #1769e0; color: #fff;
  font: 600 0.9rem/1.2 -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  cursor: pointer;
}
.copy:hover { background: #0f5bc6; border-color: #0f5bc6; }
.copy:disabled { cursor: default; opacity: 0.7; }
button:focus-visible { outline: 3px solid #111827; outline-offset: 2px; }
.clipboard-proxy { position: fixed; left: -9999px; opacity: 0; }
@keyframes ksh-fade-in { from { opacity: 0; } }
@keyframes ksh-dialog-in { from { opacity: 0; transform: translateY(6px) scale(0.99); } }
@media (prefers-reduced-motion: reduce) { .backdrop, .dialog { animation: none; } }
@media (prefers-color-scheme: dark) {
  .dialog { background: #202630; color: #f4f6f9; border-color: #3b4554; }
  .header, .footer { border-color: #3b4554; }
  .footer { background: #1b2029; }
  .close { color: #b9c1cd; }
  .close:hover { background: #303947; color: #fff; }
  .feedback { color: #b9c1cd; }
  button:focus-visible { outline-color: #fff; }
}
`;

export function showModal(
  text: string,
  direction: Direction,
  labels: ModalLabels = DEFAULT_LABELS,
  language = 'kk',
  arabicFontFamily?: string
): () => void {
  activeTeardown?.();

  const previousFocus = document.activeElement;
  const host = document.createElement(HOST_TAG);
  const root = host.attachShadow({ mode: 'closed' });

  const style = document.createElement('style');
  style.textContent = CSS;
  root.appendChild(style);

  const backdrop = document.createElement('div');
  backdrop.className = 'backdrop';

  const dialog = document.createElement('section');
  dialog.className = 'dialog';
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.setAttribute('aria-labelledby', 'ksh-result-title');

  const header = document.createElement('header');
  header.className = 'header';

  const title = document.createElement('h2');
  title.id = 'ksh-result-title';
  title.className = 'title';
  title.textContent = labels.title;

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'close';
  closeBtn.setAttribute('aria-label', labels.close);
  closeBtn.textContent = '×';
  header.append(title, closeBtn);

  const content = document.createElement('div');
  content.className = 'content';
  const para = document.createElement('p');
  para.id = 'ksh-result-text';
  para.className = 'text';
  para.dir = direction;
  para.lang = language;
  if (direction === 'rtl' && arabicFontFamily) {
    para.style.fontFamily = `"${arabicFontFamily}", ui-serif, Georgia, 'Times New Roman', serif`;
  }
  para.textContent = text;
  content.appendChild(para);

  const footer = document.createElement('footer');
  footer.className = 'footer';
  const feedback = document.createElement('span');
  feedback.className = 'feedback';
  feedback.setAttribute('role', 'status');
  feedback.setAttribute('aria-live', 'polite');
  const copyBtn = document.createElement('button');
  copyBtn.type = 'button';
  copyBtn.className = 'copy';
  copyBtn.textContent = labels.copy;
  footer.append(feedback, copyBtn);

  dialog.append(header, content, footer);
  backdrop.appendChild(dialog);
  root.appendChild(backdrop);
  document.body.appendChild(host);

  let closed = false;
  let copyTimer: number | undefined;

  const teardown = () => {
    if (closed) return;
    closed = true;
    if (copyTimer !== undefined) window.clearTimeout(copyTimer);
    document.removeEventListener('keydown', onKey);
    host.remove();
    if (activeTeardown === teardown) activeTeardown = null;
    const focusTarget = previousFocus as HTMLElement | null;
    if (focusTarget?.isConnected && typeof focusTarget.focus === 'function') {
      focusTarget.focus({ preventScroll: true });
    }
  };

  const onKey = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      teardown();
      return;
    }
    if (event.key !== 'Tab') return;

    const focusable = [closeBtn, copyBtn];
    const current = root.activeElement;
    let index = focusable.indexOf(current as HTMLButtonElement);
    if (index < 0) index = event.shiftKey ? 0 : focusable.length - 1;
    index = (index + (event.shiftKey ? -1 : 1) + focusable.length) % focusable.length;
    event.preventDefault();
    focusable[index]?.focus();
  };

  const copyText = async () => {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard API unavailable');
      await navigator.clipboard.writeText(text);
    } catch {
      const proxy = document.createElement('textarea');
      proxy.className = 'clipboard-proxy';
      proxy.value = text;
      root.appendChild(proxy);
      proxy.select();
      const copied = typeof document.execCommand === 'function' && document.execCommand('copy');
      proxy.remove();
      if (!copied) throw new Error('Copy failed');
    }
  };

  copyBtn.addEventListener('click', async () => {
    copyBtn.disabled = true;
    try {
      await copyText();
      copyBtn.textContent = labels.copied;
      feedback.textContent = labels.copied;
      copyTimer = window.setTimeout(() => {
        copyBtn.textContent = labels.copy;
        feedback.textContent = '';
        copyBtn.disabled = false;
      }, 1600);
    } catch {
      feedback.textContent = labels.copyFailed;
      copyBtn.disabled = false;
    }
  });

  closeBtn.addEventListener('click', teardown);
  backdrop.addEventListener('click', (event) => {
    if (event.target === backdrop) teardown();
  });
  document.addEventListener('keydown', onKey);
  activeTeardown = teardown;
  copyBtn.focus();

  return teardown;
}
