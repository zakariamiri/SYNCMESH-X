// Represent one editable position in the collaborative text.
export const pageBreakMarker = '\u240c';

export function createPageBreakElement(): HTMLSpanElement {
  const element = document.createElement('span');
  element.className = 'document-page-break';
  element.contentEditable = 'false';
  element.title = 'Saut de page';
  element.setAttribute('aria-label', 'Saut de page');
  element.textContent = pageBreakMarker;
  return element;
}

export function layoutEditorPages(editor: HTMLElement): void {
  const paper = editor.parentElement;
  if (!paper?.clientWidth) return;

  const rect = paper.getBoundingClientRect();
  const styles = getComputedStyle(paper);
  const width = parseFloat(styles.width);
  const scale = rect.width / width;
  if (!Number.isFinite(scale) || scale <= 0) return;
  const topInset = parseFloat(styles.paddingTop);
  const gap = parseFloat(styles.getPropertyValue('--a4-page-gap'));
  const height = width * 297 / 210;
  const pitch = height + gap;
  paper.style.setProperty('--a4-page-height', `${height}px`);
  paper.style.setProperty('--a4-top-inset', `${topInset}px`);

  let page = 0;
  for (const marker of Array.from(editor.querySelectorAll<HTMLElement>('.document-page-break'))) {
    const top = (marker.getBoundingClientRect().top - rect.top) / scale;
    page = Math.max(page, Math.floor((top - .5) / pitch)) + 1;
    const spacer = page * pitch + topInset - top;
    marker.style.setProperty('--page-break-space', `${Math.max(1, spacer)}px`);
  }
  paper.style.setProperty('--a4-minimum-pages', String(page + 1));
}

export function revealPageAfterBreak(editor: HTMLElement): void {
  const selection = window.getSelection();
  const desk = editor.closest<HTMLElement>('.rich-desk');
  if (!desk || !selection?.rangeCount || !editor.contains(selection.focusNode)) return;

  const beforeCursor = selection.getRangeAt(0).cloneRange();
  beforeCursor.setStart(editor, 0);
  const marker = Array.from(editor.querySelectorAll<HTMLElement>('.document-page-break'))
    .reverse().find(breakElement => beforeCursor.comparePoint(breakElement, 0) === 0);
  if (!marker) return;

  const deskRect = desk.getBoundingClientRect();
  const nextLine = marker.getBoundingClientRect().bottom;
  if (nextLine > deskRect.bottom - 36) desk.scrollBy({ top: nextLine - deskRect.top - 44 });
}
