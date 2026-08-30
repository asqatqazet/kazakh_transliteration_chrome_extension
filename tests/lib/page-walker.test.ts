// @vitest-environment happy-dom

import { beforeEach, describe, expect, it } from 'vitest';
import { convertPage } from '@/lib/page-walker';

describe('convertPage', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('converts text and restores the original page', () => {
    document.body.innerHTML = '<p id="text">Қазақ тілі</p>';
    const paragraph = document.querySelector('#text') as HTMLParagraphElement;

    const result = convertPage('Latin', 'Cyrillic', {});

    expect(result.stats).toEqual({ visited: 1, changed: 1 });
    expect(paragraph.textContent).not.toBe('Қазақ тілі');

    result.restore();
    expect(paragraph.textContent).toBe('Қазақ тілі');
  });

  it('skips code, explicit exclusions, and editable content', () => {
    document.body.innerHTML = `
      <code>Қазақ</code>
      <p data-no-translit>Қазақ</p>
      <div contenteditable>Қазақ</div>
      <div contenteditable="plaintext-only"><span>Қазақ</span></div>
      <p id="convert">Қазақ</p>
    `;

    const result = convertPage('Latin', 'Cyrillic', {});

    expect(result.stats).toEqual({ visited: 1, changed: 1 });
    expect(document.querySelector('code')?.textContent).toBe('Қазақ');
    expect(document.querySelector('[data-no-translit]')?.textContent).toBe('Қазақ');
    expect(document.querySelector('[contenteditable]')?.textContent).toBe('Қазақ');
    expect(document.querySelector('#convert')?.textContent).not.toBe('Қазақ');
  });

  it('restores a site-owned direction after Arabic conversion', () => {
    document.body.innerHTML = '<p id="text" style="direction: ltr">Қазақ</p>';
    const paragraph = document.querySelector('#text') as HTMLParagraphElement;

    const result = convertPage('Arabic', 'Cyrillic', {});

    expect(paragraph.style.direction).toBe('rtl');
    result.restore();
    expect(paragraph.style.direction).toBe('ltr');
  });

  it('uses LTR for Latin output and restores an original RTL direction', () => {
    document.body.innerHTML = '<p id="text" style="direction: rtl">Қазақ</p>';
    const paragraph = document.querySelector('#text') as HTMLParagraphElement;

    const result = convertPage('Latin', 'Cyrillic', {});

    expect(paragraph.style.direction).toBe('ltr');
    result.restore();
    expect(paragraph.style.direction).toBe('rtl');
  });

  it('does not overwrite text or direction that the page changed after conversion', () => {
    document.body.innerHTML = '<p id="text" style="direction: ltr">Қазақ</p>';
    const paragraph = document.querySelector('#text') as HTMLParagraphElement;
    const result = convertPage('Arabic', 'Cyrillic', {});

    paragraph.firstChild!.nodeValue = 'سايت جاڭارتۋى';
    result.restore();

    expect(paragraph.textContent).toBe('سايت جاڭارتۋى');
    expect(paragraph.style.direction).toBe('rtl');
  });
});
