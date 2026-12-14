export interface HistoryHighlight {
  boxes: { top: number; left: number; width: number; height: number }[];
  labelTop: number;
  labelLeft: number;
  color: string;
  collapsed: boolean;
}

const authorColors = ['#297342', '#7339a8', '#096b6d', '#9e4829', '#345c9b'];

export function measureHistoryHighlight(editor: HTMLElement, range: Range, authorId: string, reveal: boolean): HistoryHighlight | null {
  const paper = editor.parentElement;
  if (!paper) return null;
  const paperRect = paper.getBoundingClientRect();
  const paperWidth = parseFloat(getComputedStyle(paper).width);
  const scale = paperRect.width / paperWidth;
  if (!Number.isFinite(scale) || scale <= 0) return null;

  const lineRects = Array.from(range.getClientRects()).filter(rect => rect.height > 0 && (range.collapsed || rect.width > 0));
  if (!lineRects.length && range.collapsed) {
    const editorRect = editor.getBoundingClientRect();
    const lineHeight = parseFloat(getComputedStyle(editor).lineHeight) || 24;
    lineRects.push(new DOMRect(editorRect.left, editorRect.top, 0, lineHeight * scale));
  }
  const first = lineRects[0];
  if (!first) return null;

  if (reveal) {
    const desk = paper.closest<HTMLElement>('.rich-desk');
    const deskRect = desk?.getBoundingClientRect();
    if (desk && deskRect && (first.top < deskRect.top + 28 || first.bottom > deskRect.bottom - 28)) {
      desk.scrollBy({ top: first.top - deskRect.top - deskRect.height / 3 });
    }
  }

  let hash = 0;
  for (const character of authorId) hash = (Math.imul(hash, 31) + character.charCodeAt(0)) >>> 0;
  return {
    boxes: lineRects.map(rect => ({
      top: (rect.top - paperRect.top) / scale,
      left: (rect.left - paperRect.left) / scale,
      width: range.collapsed ? 2 : rect.width / scale,
      height: rect.height / scale
    })),
    labelTop: Math.max(2, (first.top - paperRect.top) / scale),
    labelLeft: Math.min((first.left - paperRect.left) / scale, Math.max(4, paperWidth - 176)),
    color: authorColors[hash % authorColors.length],
    collapsed: range.collapsed
  };
}
