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

export function convertPage(to: Script, from: Script | null, opts: ConvertOptions): PageConversion {
  const stats: PageWalkerStats = { visited: 0, changed: 0 };
  const textChanges: Array<{ node: Text; original: string; converted: string }> = [];
  const appliedDirection = to === 'Arabic' ? 'rtl' : 'ltr';
  const directionChanges = new Map<
    HTMLElement,
    { original: string; applied: string; nodes: Set<Text> }
  >();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const text = node.nodeValue;
      if (!text || !text.trim()) return NodeFilter.FILTER_REJECT;
      if (isSkipped(node)) return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    },
  });

  const nodes: Text[] = [];
  let current = walker.nextNode();
  while (current) {
    nodes.push(current as Text);
    current = walker.nextNode();
  }

  for (const node of nodes) {
    stats.visited += 1;
    const original = node.nodeValue ?? '';
    const converted = convert(original, to, from, opts);
    if (converted !== original) {
      node.nodeValue = converted;
      stats.changed += 1;
      textChanges.push({ node, original, converted });
      const parent = node.parentElement;
      if (parent) {
        if (!directionChanges.has(parent)) {
          directionChanges.set(parent, {
            original: parent.style.direction,
            applied: appliedDirection,
            nodes: new Set(),
          });
        }
        directionChanges.get(parent)?.nodes.add(node);
        parent.style.direction = appliedDirection;
      }
    }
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
      for (const [element, change] of directionChanges) {
        const connectedNodes = [...change.nodes].filter((node) => node.isConnected);
        const stillOwned =
          connectedNodes.length > 0 &&
          connectedNodes.every((node) => extensionOwnedNodes.has(node));
        if (element.isConnected && stillOwned && element.style.direction === change.applied) {
          element.style.direction = change.original;
        }
      }
    },
  };
}
