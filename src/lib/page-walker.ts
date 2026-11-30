import { convert, type ConvertOptions, type Script } from './converter';

const SKIP_TAGS = new Set([
  'CODE',
  'PRE',
  'TEXTAREA',
  'INPUT',
  'SCRIPT',
  'STYLE',
  'NOSCRIPT',
  'KBD',
  'SAMP',
  'VAR',
]);

const SKIP_ATTR = 'data-no-translit';

function isSkipped(node: Node): boolean {
  let el: Node | null = node;
  while (el) {
    if (el instanceof Element) {
      if (SKIP_TAGS.has(el.tagName)) return true;
      if (el.hasAttribute(SKIP_ATTR)) return true;
      const editable = el.getAttribute('contenteditable');
      if (editable !== null && editable.toLowerCase() !== 'false') return true;
    }
    el = el.parentNode;
  }
  return false;
}

export interface PageWalkerStats {
  visited: number;
  changed: number;
}

export interface PageConversion {
  stats: PageWalkerStats;
  restore: () => void;
}

interface FontChange {
  original: string;
  originalPriority: string;
  applied: string;
}

interface ElementChange {
  originalDirection: string;
  nodes: Set<Text>;
  font?: FontChange;
}

const FONT_PROPERTY = 'font-family';

export function convertPage(
  to: Script,
  from: Script | null,
  opts: ConvertOptions,
  arabicFontFamily?: string
): PageConversion {
  const stats: PageWalkerStats = { visited: 0, changed: 0 };
  const textChanges: Array<{ node: Text; original: string; converted: string }> = [];
  const appliedDirection = to === 'Arabic' ? 'rtl' : 'ltr';
  const elementChanges = new Map<HTMLElement, ElementChange>();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const text = node.nodeValue;
      if (!text || !text.trim()) return NodeFilter.FILTER_REJECT;
      if (isSkipped(node)) return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    },
  });

  // Read the original families before changing any ancestor styles.
  for (let current = walker.nextNode(); current; current = walker.nextNode()) {
    const node = current as Text;
    stats.visited += 1;
    const original = node.nodeValue ?? '';
    const converted = convert(original, to, from, opts);
    if (converted === original) continue;
    textChanges.push({ node, original, converted });
    const parent = node.parentElement;
    if (!parent) continue;

    let change = elementChanges.get(parent);
    if (!change) {
      change = { originalDirection: parent.style.direction, nodes: new Set() };
      if (to === 'Arabic' && arabicFontFamily) {
        const fallback = getComputedStyle(parent).fontFamily || 'sans-serif';
        change.font = {
          original: parent.style.getPropertyValue(FONT_PROPERTY),
          originalPriority: parent.style.getPropertyPriority(FONT_PROPERTY),
          applied: `"${arabicFontFamily}", ${fallback}`,
        };
      }
      elementChanges.set(parent, change);
    }
    change.nodes.add(node);
  }

  for (const { node, converted } of textChanges) node.nodeValue = converted;
  stats.changed = textChanges.length;
  for (const [element, { font }] of elementChanges) {
    element.style.direction = appliedDirection;
    if (!font) continue;
    element.style.setProperty(FONT_PROPERTY, font.applied, 'important');
    font.applied = element.style.getPropertyValue(FONT_PROPERTY);
  }

  return {
    stats,
    restore() {
      const extensionOwnedNodes = new Set<Text>();
      for (const { node, original, converted } of textChanges) {
        // Avoid overwriting content that the page changed after conversion.
        if (node.isConnected && node.nodeValue === converted) {
          extensionOwnedNodes.add(node);
          node.nodeValue = original;
        }
      }
      for (const [element, change] of elementChanges) {
        if (!element.isConnected) continue;
        const connectedNodes = [...change.nodes].filter((node) => node.isConnected);
        const stillOwned =
          connectedNodes.length > 0 &&
          connectedNodes.every((node) => extensionOwnedNodes.has(node));
        if (stillOwned && element.style.direction === appliedDirection) {
          element.style.direction = change.originalDirection;
        }
        const { font } = change;
        if (
          font &&
          element.style.getPropertyValue(FONT_PROPERTY) === font.applied &&
          element.style.getPropertyPriority(FONT_PROPERTY) === 'important'
        ) {
          element.style.setProperty(FONT_PROPERTY, font.original, font.originalPriority);
        }
      }
    },
  };
}
