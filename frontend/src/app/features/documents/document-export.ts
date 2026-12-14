import type { Content } from 'pdfmake/interfaces';
import type { Row, Sheet } from 'write-excel-file/browser';
import type { DocumentBlock } from './document-collaboration';
import { pageBreakMarker } from './document-page-break';

export type DocumentExportFormat = 'pdf' | 'docx' | 'xlsx' | 'txt';
export interface DocumentExportResult { blob: Blob; omittedImages: number; pageCount?: number }

interface RunStyle {
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  fontSize?: number;
}

interface TextRun extends RunStyle { text: string }
type TextBlock = { kind: 'text'; runs: TextRun[]; heading?: number };
type ImageBlock = { kind: 'image'; alt: string; image?: HTMLImageElement };
type ExportBlock = TextBlock | { kind: 'table'; cells: string[][] } | ImageBlock | { kind: 'page-break' };
type ImageData = { dataUrl: string; width: number; height: number };
const imageCache = new WeakMap<HTMLImageElement, { source: string; width: number; pixels: Promise<ImageData | undefined> }>();

const blockTags = new Set(['ADDRESS', 'BLOCKQUOTE', 'DIV', 'FIGCAPTION', 'FIGURE', 'LI', 'OL', 'P', 'PRE', 'UL']);

function readStyle(element: HTMLElement, inherited: RunStyle): RunStyle {
  const decoration = element.style.textDecorationLine || element.style.textDecoration;
  const inlineSize = /^([\d.]+)(px|pt)$/.exec(element.style.fontSize);
  const legacySize = element.tagName === 'FONT' ? Number(element.getAttribute('size')) : 0;
  const size = inlineSize ? Number(inlineSize[1]) * (inlineSize[2] === 'px' ? .75 : 1)
    : [0, 10, 13, 16, 18, 24, 32, 48][legacySize] * .75;
  return {
    bold: inherited.bold || ['B', 'STRONG'].includes(element.tagName)
      || element.style.fontWeight === 'bold' || Number(element.style.fontWeight) >= 600,
    italic: inherited.italic || ['I', 'EM'].includes(element.tagName) || element.style.fontStyle === 'italic',
    underline: inherited.underline || element.tagName === 'U' || decoration.includes('underline'),
    strike: inherited.strike || ['S', 'STRIKE', 'DEL'].includes(element.tagName) || decoration.includes('line-through'),
    fontSize: size > 0 && size <= 96 ? size : inherited.fontSize
  };
}

function listMarker(item: HTMLElement): string {
  const list = item.parentElement;
  if (list instanceof HTMLOListElement) return `${list.start + Array.from(list.children).indexOf(item)}. `;
  if (list?.classList.contains('editor-checklist')) return item.classList.contains('is-checked') ? '☑ ' : '☐ ';
  return '• ';
}

function readEditor(editor: HTMLElement): ExportBlock[] {
  const blocks: ExportBlock[] = [];
  let runs: TextRun[] = [];
  const flush = (heading?: number, keepBlankLine = false) => {
    if (runs.some(run => run.text.trim())) blocks.push({ kind: 'text', runs, heading });
    else if (keepBlankLine && runs.some(run => run.text.includes('\n'))) {
      blocks.push({ kind: 'text', runs: [{ text: '\u00a0', fontSize: runs[0]?.fontSize }] });
    }
    runs = [];
  };
  const visit = (node: Node, inherited: RunStyle) => {
    if (node.nodeType === Node.TEXT_NODE) {
      for (const [index, text] of (node.textContent ?? '').split(pageBreakMarker).entries()) {
        if (index) {
          flush();
          blocks.push({ kind: 'page-break' });
        }
        if (text) runs.push({ text, ...inherited });
      }
      return;
    }
    if (!(node instanceof HTMLElement)) return;
    if (node instanceof HTMLImageElement) {
      flush();
      blocks.push({ kind: 'image', alt: node.alt, image: node });
      return;
    }
    if (node instanceof HTMLTableElement) {
      flush();
      const cells = Array.from(node.rows, row => Array.from(row.cells, cell => cell.innerText));
      if (cells.some(row => row.length)) blocks.push({ kind: 'table', cells });
      return;
    }
    if (node.tagName === 'BR') {
      runs.push({ text: '\n', ...inherited });
      return;
    }
    const heading = /^H[1-6]$/.test(node.tagName) ? Number(node.tagName[1]) : undefined;
    const isBlock = !!heading || blockTags.has(node.tagName);
    if (isBlock) flush();
    const style = readStyle(node, inherited);
    if (node.tagName === 'LI') runs.push({ text: listMarker(node), ...style });
    for (const child of Array.from(node.childNodes)) visit(child, style);
    if (isBlock) flush(heading, true);
  };

  const style = readStyle(editor, {});
  for (const child of Array.from(editor.childNodes)) visit(child, style);
  flush();
  return blocks;
}

function paragraphText(block: TextBlock): string {
  return block.runs.map(run => run.text).join('');
}

function imageLabel(block: ImageBlock): string {
  return block.alt ? `[Image : ${block.alt}]` : '[Image]';
}

function rectangularCells(cells: string[][]): string[][] {
  const columns = Math.max(...cells.map(row => row.length));
  return cells.map(row => Array.from({ length: columns }, (_, index) => row[index] ?? ''));
}

function rasterizeImage(source: CanvasImageSource, naturalWidth: number, naturalHeight: number, width: number): ImageData | undefined {
  const canvas = document.createElement('canvas');
  const scale = Math.min(1, 1200 / Math.max(naturalWidth, naturalHeight));
  canvas.width = Math.max(1, Math.round(naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(naturalHeight * scale));
  const context = canvas.getContext('2d');
  if (!context) return undefined;
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  return { dataUrl: canvas.toDataURL('image/png'), width, height: width * naturalHeight / naturalWidth };
}

async function captureImage(block: ImageBlock): Promise<ImageData | undefined> {
  const image = block.image;
  if (!image?.complete || !image.naturalWidth || !image.naturalHeight) return undefined;
  const source = image.currentSrc;
  const width = Math.min(image.width || image.naturalWidth, 600);
  const cached = imageCache.get(image);
  if (cached?.source === source && cached.width === width) return cached.pixels;
  const pixels = readImagePixels(image, source, width);
  imageCache.set(image, { source, width, pixels });
  return pixels;
}

async function readImagePixels(image: HTMLImageElement, source: string, width: number): Promise<ImageData | undefined> {
  try {
    return rasterizeImage(image, image.naturalWidth, image.naturalHeight, width);
  } catch {
    if (!source.startsWith('https://')) return undefined;
    try {
      const response = await fetch(source, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(5000) });
      if (!response.ok) return undefined;
      const bitmap = await createImageBitmap(await response.blob());
      try {
        return rasterizeImage(bitmap, bitmap.width, bitmap.height, width);
      } finally {
        bitmap.close();
      }
    } catch {
      return undefined;
    }
  }
}

async function writePdf(title: string, blocks: ExportBlock[], images: Map<ImageBlock, ImageData>): Promise<{ blob: Blob; pageCount: number }> {
  const [{ default: pdfMake }, { default: fonts }] = await Promise.all([
    import('pdfmake/build/pdfmake'), import('pdfmake/build/vfs_fonts')
  ]);
  pdfMake.addVirtualFileSystem(fonts);
  const content: Content[] = [{ text: title, fontSize: 22, bold: true, margin: [0, 0, 0, 16] }];
  for (const block of blocks) {
    if (block.kind === 'page-break') {
      content.push({ text: '', pageBreak: 'before' });
    } else if (block.kind === 'text') {
      content.push({
        text: block.runs.map(run => ({ text: run.text, bold: run.bold || undefined, italics: run.italic,
          fontSize: run.fontSize,
          decoration: [run.underline ? 'underline' : null, run.strike ? 'lineThrough' : null]
            .filter((value): value is 'underline' | 'lineThrough' => value !== null) })),
        fontSize: block.heading ? Math.max(12, 22 - block.heading * 2) : 11,
        bold: !!block.heading,
        margin: [0, 0, 0, 7]
      });
    } else if (block.kind === 'table') {
      const body = rectangularCells(block.cells);
      content.push({ table: { body, widths: body[0].map(() => '*') }, layout: 'lightHorizontalLines', margin: [0, 0, 0, 10] });
    } else {
      const image = images.get(block);
      content.push(image ? { image: image.dataUrl, fit: [Math.min(480, image.width * .75), 640], margin: [0, 0, 0, 10] }
        : { text: imageLabel(block), italics: true });
    }
  }
  let pageCount = 1;
  const blob = await pdfMake.createPdf({
    pageSize: 'A4', pageMargins: 44, info: { title }, content,
    footer: (_page, total) => {
      pageCount = total;
      return null;
    }
  }).getBlob();
  return { blob, pageCount };
}

async function writeWord(title: string, blocks: ExportBlock[], images: Map<ImageBlock, ImageData>): Promise<Blob> {
  const { Document, HeadingLevel, ImageRun, Packer, PageBreak, Paragraph, Table, TableCell, TableRow, TextRun, WidthType } = await import('docx');
  const headings = [HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3,
    HeadingLevel.HEADING_4, HeadingLevel.HEADING_5, HeadingLevel.HEADING_6];
  const children: (InstanceType<typeof Paragraph> | InstanceType<typeof Table>)[] = [new Paragraph({ text: title, heading: HeadingLevel.TITLE })];
  for (const block of blocks) {
    if (block.kind === 'page-break') {
      children.push(new Paragraph({ children: [new PageBreak()] }));
    } else if (block.kind === 'text') {
      children.push(new Paragraph({ heading: block.heading ? headings[block.heading - 1] : undefined, spacing: { after: 100 },
        children: block.runs.flatMap(run => run.text.split('\n').map((text, index) => new TextRun({
          text, break: index ? 1 : undefined, bold: run.bold || undefined, italics: run.italic || undefined,
          underline: run.underline ? {} : undefined, strike: run.strike || undefined,
          size: run.fontSize ? Math.round(run.fontSize * 2) : undefined
        }))) }));
    } else if (block.kind === 'table') {
      children.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE },
        rows: rectangularCells(block.cells).map(row => new TableRow({ children: row.map(cell => new TableCell({
          children: cell.split('\n').map(text => new Paragraph(text))
        })) })) }));
    } else {
      const image = images.get(block);
      if (image) {
        const scale = Math.min(1, 780 / image.height);
        children.push(new Paragraph({ children: [new ImageRun({ type: 'png', data: image.dataUrl,
          transformation: { width: Math.max(1, Math.round(image.width * scale)), height: Math.max(1, Math.round(image.height * scale)) },
          altText: { title: block.alt, description: block.alt, name: 'Image' }
        })] }));
      } else children.push(new Paragraph(imageLabel(block)));
    }
  }
  return Packer.toBlob(new Document({ title, sections: [{ properties: { page: { size: { width: 11906, height: 16838 } } }, children }] }));
}

function excelText(value: string): string[] {
  return value.split('\n').flatMap(line => line.match(/[\s\S]{1,16000}/gu) ?? ['']);
}

async function writeExcel(title: string, blocks: ExportBlock[]): Promise<Blob> {
  const { default: writeExcelFile } = await import('write-excel-file/browser');
  const rows: Row[] = [[{ value: title, fontWeight: 'bold' }]];
  const sheets: Sheet<Blob>[] = [{ sheet: 'Document', data: rows, columns: [{ width: 85 }] }];
  for (const block of blocks) {
    if (block.kind === 'table') {
      const name = `Tableau ${sheets.length}`;
      const cells = rectangularCells(block.cells);
      rows.push([name]);
      sheets.push({ sheet: name, data: cells.map(row => row.map(value => ({ value, type: String, wrap: true }))),
        columns: cells[0].map(() => ({ width: 24 })) });
    } else if (block.kind !== 'page-break') {
      for (const value of excelText(block.kind === 'text' ? paragraphText(block) : imageLabel(block))) {
        rows.push([{ value, type: String, wrap: true }]);
      }
    }
  }
  return writeExcelFile(sheets).toBlob();
}

export async function exportDocument(format: DocumentExportFormat, title: string, editor: HTMLElement, sharedBlocks: DocumentBlock[]):
  Promise<DocumentExportResult> {
  if (format === 'txt') {
    const parts = sharedBlocks.map(block => block.kind === 'table'
      ? block.cells.map(row => row.join('\t')).join('\n') : imageLabel(block));
    const text = [editor.innerText.replaceAll(pageBreakMarker, '\f'), ...parts].filter(Boolean).join('\n\n');
    return { blob: new Blob([text], { type: 'text/plain;charset=utf-8' }), omittedImages: 0 };
  }
  const blocks = readEditor(editor);
  const imagesInSheet = new Map(Array.from(editor.parentElement?.querySelectorAll<HTMLImageElement>('img[data-block-id]') ?? [],
    image => [image.dataset['blockId'], image]));
  for (const block of sharedBlocks) {
    if (block.kind === 'table') blocks.push(block);
    else blocks.push({ kind: 'image', alt: block.alt, image: imagesInSheet.get(block.id) });
  }

  if (format === 'xlsx') return { blob: await writeExcel(title, blocks), omittedImages: 0 };

  const images = new Map<ImageBlock, ImageData>();
  const imageBlocks = blocks.filter(block => block.kind === 'image');
  await Promise.all(imageBlocks.map(async block => {
    const pixels = await captureImage(block);
    if (pixels) images.set(block, pixels);
  }));
  const omittedImages = imageBlocks.length - images.size;
  if (format === 'pdf') return { ...await writePdf(title, blocks, images), omittedImages };
  return { blob: await writeWord(title, blocks, images), omittedImages };
}
