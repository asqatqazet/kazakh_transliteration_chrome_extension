import type { BundledArabicFont } from './arabic-fonts';
import type { Script } from './converter';

export interface ArabicFontRequest {
  type: 'get-arabic-font';
  font: BundledArabicFont;
}

export type RuntimeMessage =
  | {
      type: 'convert-selection';
      to: Script;
      from: Script | null;
      selectionText: string;
    }
  | {
      type: 'convert-page';
      to: Script;
      from: Script | null;
    }
  | {
      // Popup-initiated: content script reads window.getSelection() itself.
      type: 'popup-convert-selection';
      to: Script;
      from: Script | null;
    }
  | { type: 'get-page-state' }
  | { type: 'restore-page' };

export interface RuntimeResponse {
  ok: boolean;
  error?: string;
  stats?: { visited: number; changed: number };
  pageConverted?: boolean;
}
