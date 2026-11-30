export const ARABIC_FONTS = {
  'noto-sans-arabic': 'KSH Noto Sans Arabic',
  'scheherazade-new': 'KSH Scheherazade New',
  'noto-kufi-arabic': 'KSH Noto Kufi Arabic',
} as const;

export type BundledArabicFont = keyof typeof ARABIC_FONTS;
export type ArabicFont = BundledArabicFont | 'system';

export const DEFAULT_ARABIC_FONT = 'noto-sans-arabic';

// Preserve the site's Latin/Cyrillic text, spaces, and Western digits even
// when a bundled face contains glyphs for them.
const ARABIC_RANGE = 'U+0600-06FF, U+0750-077F, U+0870-08FF, U+FB50-FDFF, U+FE70-FEFF';
const loadedFonts = new Map<BundledArabicFont, Promise<string | undefined>>();

export function isBundledArabicFont(value: unknown): value is BundledArabicFont {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(ARABIC_FONTS, value);
}

export function normalizeArabicFont(value: unknown): ArabicFont {
  return value === 'system' || isBundledArabicFont(value) ? value : DEFAULT_ARABIC_FONT;
}

export function loadArabicFont(
  font: ArabicFont,
  readFont: (font: BundledArabicFont) => Promise<ArrayBuffer>
): Promise<string | undefined> {
  if (font === 'system') return Promise.resolve(undefined);

  const existing = loadedFonts.get(font);
  if (existing) return existing;

  const family = ARABIC_FONTS[font];
  const pending = readFont(font)
    .then(async (bytes) => {
      // A binary source works under site CSP without a page-visible font URL.
      const face = new FontFace(family, bytes, { unicodeRange: ARABIC_RANGE });
      await face.load();
      document.fonts.add(face);
      return family;
    })
    .catch(() => {
      loadedFonts.delete(font);
      return undefined; // Conversion still works with the browser's fallback.
    });
  loadedFonts.set(font, pending);
  return pending;
}
