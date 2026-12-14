import * as Y from 'yjs';
import { DocumentOfflineUpdates } from '../../core/documents/document-offline-updates';
import { createPageBreakElement, pageBreakMarker } from './document-page-break';

export interface CollaborationChange {
  id: string;
  authorId: string;
  createdAt: string;
  added: string;
  removed: string;
  anchor?: { start: string; end: string | null };
}

export const collaborationFonts = ['Arial', 'Georgia', 'Verdana', 'Times New Roman', 'Courier New'] as const;
export type ListKind = 'numbered' | 'bulleted' | 'checklist';
export type DocumentImageSource = { url: string } | { fileId: string };
export type DocumentBlock = { id: string; kind: 'table'; cells: string[][] }
  | { id: string; kind: 'image'; source: DocumentImageSource; alt: string; width: number | null };

export const isFileId = (id: unknown): id is string => typeof id === 'string'
  && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id);

function imageSource(url: unknown, fileId: unknown): DocumentImageSource | null {
  if (isFileId(fileId)) return { fileId };
  if (typeof url !== 'string' || url.length > 2048) return null;
  const parsed = URL.parse(url);
  return parsed?.protocol === 'https:' && !parsed.username && !parsed.password ? { url: parsed.href } : null;
}
export type ParagraphStyle = {
  font: string;
  size: number;
  color: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  highlight?: boolean;
  heading?: number;
  alignment?: string;
  block?: 'quote' | 'code' | '';
};

interface PendingUpdate {
  bytes: Uint8Array;
  storedId?: number | null;
}

interface CollaborationStatus {
  message: string;
  editable: boolean;
  connected: boolean;
  pending: boolean;
  safelyStored: boolean;
}

const maxMessageBytes = 128 * 1024;

export class DocumentCollaboration {
  private readonly state = new Y.Doc();
  private readonly text = this.state.getText('paragraph');
  private readonly style = this.state.getMap('paragraph-style');
  private readonly blocks = this.state.getArray<Y.Map<unknown>>('document-blocks');
  private readonly outbox: DocumentOfflineUpdates;
  private socket?: WebSocket;
  private insertion?: { start: Y.RelativePosition; end: Y.RelativePosition };
  private inFlight: PendingUpdate[] = [];
  private queued: PendingUpdate[] = [];
  private sendTimer?: ReturnType<typeof setTimeout>;
  private responseTimer?: ReturnType<typeof setTimeout>;
  private retryTimer?: ReturnType<typeof setTimeout>;
  private retryDelay = 1000;
  private online = navigator.onLine;
  private connecting = false;
  private initialized = false;
  private sessionReady = false;
  private destroyed = false;
  private checkpoint?: { id: string; sent: boolean; timer: ReturnType<typeof setTimeout>; resolve: () => void; reject: (error: Error) => void };
  private ready = false;
  private writable = false;
  private failure = '';

  constructor(
    private readonly editor: HTMLElement,
    private readonly id: string,
    userId: string,
    private readonly accessToken: () => Promise<string>,
    private readonly status: (status: CollaborationStatus) => void,
    private readonly metadata: (message: { changes?: CollaborationChange[]; presence?: string[]; style?: ParagraphStyle; blocks?: DocumentBlock[] }) => void
  ) {
    this.outbox = new DocumentOfflineUpdates(userId, id);
    this.blocks.observeDeep(() => this.publishBlocks());
    void this.initialize();
  }

  private async initialize(): Promise<void> {
    try {
      this.queued = (await this.outbox.load()).map(({ id, bytes }) => ({ storedId: id, bytes }));
    } catch {
      // Online editing can continue if the browser blocks local storage.
    }
    if (this.destroyed) return;
    this.initialized = true;
    this.publishStatus();
    void this.connect();
  }

  private async connect(): Promise<void> {
    if (this.destroyed || !this.initialized || !this.online || this.connecting || this.socket || this.failure) return;
    this.connecting = true;
    this.publishStatus();
    try {
      const token = await this.accessToken();
      if (this.destroyed || !this.online) return;
      this.openSocket(token);
    } catch {
      this.scheduleRetry();
    } finally {
      this.connecting = false;
      this.publishStatus();
    }
  }

  private openSocket(token: string): void {
    const url = new URL('/document-collaboration', location.origin);
    url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const socket = new WebSocket(url);
    this.socket = socket;
    socket.binaryType = 'arraybuffer';
    this.waitForReply();
    socket.onopen = () => socket.send(JSON.stringify({ id: this.id, token }));
    socket.onmessage = event => {
      if (typeof event.data === 'string') {
        const message = JSON.parse(event.data);
        if (this.checkpoint && message.checkpointId === this.checkpoint.id) {
          this.finishCheckpoint(message.checkpointError);
        } else if (message.error) {
          this.failure = message.error;
          this.writable = false;
          this.finishCheckpoint(message.error);
          this.disconnect();
          this.publishStatus();
        } else if (message.saved) {
          this.acknowledgeUpdates();
        } else if (typeof message.canEdit === 'boolean') {
          this.writable = message.canEdit === true;
        } else if (message.changes || message.presence) {
          this.metadata(message);
        }
        return;
      }
      this.receiveUpdate(new Uint8Array(event.data));
    };
    socket.onclose = event => {
      if (event.code === 1008) {
        this.writable = false;
        this.failure = 'Accès à la coédition interrompu. Reconnectez-vous pour vérifier vos droits.';
      }
      this.connectionInterrupted();
    };
  }

  private receiveUpdate(bytes: Uint8Array): void {
    const selection = window.getSelection();
    const cursor = selection?.anchorNode && this.editor.contains(selection.anchorNode)
      ? Y.createRelativePositionFromTypeIndex(this.text, Math.min(this.textOffset(selection.anchorNode, selection.anchorOffset), this.text.length))
      : null;
    Y.applyUpdate(this.state, bytes);
    if (!this.sessionReady) {
      clearTimeout(this.responseTimer);
      if (this.writable) {
        for (const update of this.queued) Y.applyUpdate(this.state, update.bytes);
      }
      this.sessionReady = true;
      this.retryDelay = 1000;
    }
    this.renderStyle();
    const content = this.text.toString();
    if (!this.ready || this.editor.textContent !== content) {
      this.renderText(content);
      const offset = cursor && Y.createAbsolutePositionFromRelativePosition(cursor, this.state)?.index;
      if (offset != null) this.placeCursor(offset);
    }
    this.ready = true;
    this.publishStatus();
    this.flush();
  }

  input(): void {
    if (!this.canEdit) return;
    this.updateText(this.text, this.editor.textContent ?? '');
  }

  private updateText(text: Y.Text, after: string): void {
    const before = text.toString();
    if (before === after) return;
    let start = 0;
    while (start < before.length && start < after.length && before[start] === after[start]) start++;
    let tail = 0;
    while (tail < before.length - start && tail < after.length - start
      && before[before.length - 1 - tail] === after[after.length - 1 - tail]) tail++;
    const vector = Y.encodeStateVector(this.state);
    this.state.transact(() => {
      text.delete(start, before.length - start - tail);
      text.insert(start, after.slice(start, after.length - tail));
    });
    this.queueUpdate(vector);
  }

  get canEdit(): boolean {
    return this.ready && this.writable;
  }

  get canSaveInWorkspace(): boolean {
    return this.canEdit && this.sessionReady && this.socket?.readyState === WebSocket.OPEN;
  }

  rangeForChange(change: CollaborationChange): Range | null {
    const current = this.text.toString();
    if (!this.ready || this.editor.textContent !== current) return null;

    let start: number;
    let end: number;
    if (change.anchor) {
      start = this.resolveAnchor(change.anchor.start);
      end = change.anchor.end ? this.resolveAnchor(change.anchor.end) : start;
      if (start < 0 || end < start || current.slice(start, end) !== change.added) return null;
    } else {
      if (!change.added.trim()) return null;
      start = current.indexOf(change.added);
      if (start === -1 || current.indexOf(change.added, start + 1) !== -1) return null;
      end = start + change.added.length;
    }
    return this.editorRange(start, end);
  }

  private resolveAnchor(encoded: string): number {
    try {
      const bytes = Uint8Array.from(atob(encoded), character => character.charCodeAt(0));
      const position = Y.createAbsolutePositionFromRelativePosition(Y.decodeRelativePosition(bytes), this.state);
      return position?.type === this.text ? position.index : -1;
    } catch {
      return -1;
    }
  }

  private editorRange(start: number, end: number): Range {
    const pointAt = (offset: number): [Node, number] => {
      const walker = document.createTreeWalker(this.editor, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const length = node.textContent?.length ?? 0;
        if (offset <= length) return [node, offset];
        offset -= length;
      }
      return [this.editor, this.editor.childNodes.length];
    };
    const range = document.createRange();
    range.setStart(...pointAt(start));
    range.setEnd(...pointAt(end));
    return range;
  }

  saveInWorkspace(): Promise<void> {
    if (!this.canSaveInWorkspace || this.checkpoint) return Promise.reject(new Error('L’enregistrement est indisponible pour le moment.'));
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => this.finishCheckpoint('Le serveur n’a pas confirmé l’enregistrement. Vous pouvez réessayer.'), 30_000);
      this.checkpoint = { id: crypto.randomUUID(), sent: false, timer, resolve, reject };
      this.flush();
    });
  }

  private finishCheckpoint(error?: string): void {
    if (!this.checkpoint) return;
    const { timer, resolve, reject } = this.checkpoint;
    clearTimeout(timer);
    this.checkpoint = undefined;
    if (error) reject(new Error(error));
    else resolve();
  }

  insertTable(rows: number, columns: number): boolean {
    if (!this.canEdit || !this.validDimensions(rows, columns)) return false;
    const cells = new Y.Array<Y.Text>();
    cells.push(Array.from({ length: rows * columns }, () => new Y.Text()));
    this.appendBlock({ kind: 'table', rows, columns, cells });
    return true;
  }

  insertImage(source: DocumentImageSource, alt: string): boolean {
    if (!this.canEdit) return false;
    const checked = 'fileId' in source ? imageSource(null, source.fileId) : imageSource(source.url, null);
    if (!checked) return false;
    this.appendBlock({ kind: 'image', ...checked, alt: alt.slice(0, 255) });
    return true;
  }

  updateTableCell(id: string, row: number, column: number, value: string): void {
    if (!this.canEdit) return;
    const block = this.blocks.toArray().find(item => item instanceof Y.Map && item.get('id') === id);
    const rows = block?.get('rows');
    const columns = block?.get('columns');
    const cells = block?.get('cells');
    if (block?.get('kind') !== 'table' || typeof rows !== 'number' || typeof columns !== 'number'
      || !(cells instanceof Y.Array) || row < 0 || row >= rows || column < 0 || column >= columns) return;
    const cell = cells.get(row * columns + column);
    if (cell instanceof Y.Text) this.updateText(cell, value.slice(0, 1000));
  }

  resizeImage(id: string, width: number): void {
    if (!this.canEdit) return;
    const block = this.blocks.toArray().find(item => item instanceof Y.Map && item.get('id') === id);
    if (block?.get('kind') !== 'image' || block.get('width') === width) return;
    const vector = Y.encodeStateVector(this.state);
    block.set('width', width);
    this.queueUpdate(vector);
  }

  removeBlock(id: string): void {
    if (!this.canEdit) return;
    const index = this.blocks.toArray().findIndex(item => item instanceof Y.Map && item.get('id') === id);
    if (index < 0) return;
    const vector = Y.encodeStateVector(this.state);
    this.blocks.delete(index);
    this.queueUpdate(vector);
  }

  private appendBlock(values: Record<string, unknown>): void {
    const block = new Y.Map(Object.entries({ id: crypto.randomUUID(), ...values }));
    const vector = Y.encodeStateVector(this.state);
    this.blocks.push([block]);
    this.queueUpdate(vector);
  }

  private validDimensions(rows: number, columns: number): boolean {
    return Number.isInteger(rows) && rows >= 1 && rows <= 30 && Number.isInteger(columns) && columns >= 1 && columns <= 12;
  }

  private publishBlocks(): void {
    const blocks: DocumentBlock[] = [];
    for (const block of this.blocks.toArray()) {
      if (!(block instanceof Y.Map)) continue;
      const id = block.get('id');
      if (!isFileId(id)) continue;
      if (block.get('kind') === 'table') {
        const rows = block.get('rows');
        const columns = block.get('columns');
        const cells = block.get('cells');
        if (typeof rows !== 'number' || typeof columns !== 'number' || !this.validDimensions(rows, columns)
          || !(cells instanceof Y.Array) || cells.length !== rows * columns) continue;
        blocks.push({ id, kind: 'table', cells: Array.from({ length: rows }, (_, row) =>
          Array.from({ length: columns }, (_, column) => {
            const cell = cells.get(row * columns + column);
            return cell instanceof Y.Text ? cell.toString() : '';
          })) });
      } else if (block.get('kind') === 'image') {
        const source = imageSource(block.get('url'), block.get('fileId'));
        if (!source) continue;
        const alt = block.get('alt');
        const width = block.get('width');
        blocks.push({ id, kind: 'image', source, alt: typeof alt === 'string' ? alt.slice(0, 255) : 'Image du document',
          width: typeof width === 'number' && width >= 32 && width <= 3000 ? width : null });
      }
    }
    this.metadata({ blocks });
  }

  format<K extends keyof ParagraphStyle>(key: K, value: ParagraphStyle[K]): void {
    if (!this.canEdit || this.style.get(key) === value) return;
    const vector = Y.encodeStateVector(this.state);
    this.style.set(key, value);
    this.renderStyle();
    this.queueUpdate(vector);
  }

  clearFormatting(): void {
    if (!this.canEdit || !this.style.size) return;
    const vector = Y.encodeStateVector(this.state);
    this.state.transact(() => this.style.clear());
    this.renderStyle();
    this.queueUpdate(vector);
  }

  insertLineBreak(): void {
    this.insertText('\n');
  }

  insertPageBreak(): void {
    this.insertText(pageBreakMarker);
  }

  rememberSelection(): void {
    const selection = window.getSelection();
    if (!selection?.rangeCount) return;
    const selected = selection.getRangeAt(0);
    if (!this.editor.contains(selected.commonAncestorContainer)) return;
    const start = this.textOffset(selected.startContainer, selected.startOffset);
    this.insertion = {
      start: Y.createRelativePositionFromTypeIndex(this.text, start),
      end: Y.createRelativePositionFromTypeIndex(this.text, start + selected.toString().length)
    };
  }

  insertText(value: string): void {
    const { start, end } = this.selectionOffsets();
    this.replaceText(start, end - start, value, start + value.length);
  }

  formatList(kind: ListKind): void {
    const { start } = this.selectionOffsets();
    const content = this.text.toString();
    const prefixText = content.slice(0, start);
    const lastBreak = prefixText.lastIndexOf(pageBreakMarker);
    const lineStart = Math.max(prefixText.lastIndexOf('\n'), lastBreak) + 1;
    const previousLine = content.slice(lastBreak + 1, lineStart).split('\n').at(-2) ?? '';
    const marker = /^(?:\d+\. |[•☐☑] )/.exec(content.slice(lineStart))?.[0] ?? '';
    const previousNumber = /^(\d+)\. /.exec(previousLine)?.[1];
    const prefixes = { numbered: `${Number(previousNumber ?? 0) + 1}. `, bulleted: '• ', checklist: '☐ ' };
    const currentKind = /^\d/.test(marker) ? 'numbered' : marker === '• ' ? 'bulleted' : 'checklist';
    let replacement = prefixes[kind];
    if (marker && currentKind === kind) replacement = marker === '☐ ' ? '☑ ' : '';
    const cursor = lineStart + replacement.length + Math.max(0, start - lineStart - marker.length);
    this.replaceText(lineStart, marker.length, replacement, cursor);
  }

  private selectionOffsets(): { start: number; end: number } {
    this.rememberSelection();
    const insertion = this.insertion;
    const start = insertion && Y.createAbsolutePositionFromRelativePosition(insertion.start, this.state)?.index;
    const end = insertion && Y.createAbsolutePositionFromRelativePosition(insertion.end, this.state)?.index;
    const length = this.text.length;
    return { start: start ?? length, end: end ?? length };
  }

  private replaceText(start: number, length: number, value: string, cursor: number): void {
    if (!this.canEdit || (!length && !value)) return;
    const vector = Y.encodeStateVector(this.state);
    this.state.transact(() => {
      if (length) this.text.delete(start, length);
      if (value) this.text.insert(start, value);
    });
    this.renderText(this.text.toString());
    this.editor.focus();
    this.placeCursor(cursor);
    this.rememberSelection();
    this.queueUpdate(vector);
  }

  private textOffset(node: Node, offset: number): number {
    if (node === this.editor.firstChild && node.nodeType === Node.TEXT_NODE) return offset;
    const range = document.createRange();
    range.selectNodeContents(this.editor);
    range.setEnd(node, offset);
    return range.toString().length;
  }

  private renderText(content: string): void {
    if (!content.includes(pageBreakMarker)) {
      this.editor.textContent = content;
      return;
    }
    const nodes: Node[] = [];
    for (const [index, part] of content.split(pageBreakMarker).entries()) {
      if (index) nodes.push(createPageBreakElement());
      if (part) nodes.push(document.createTextNode(part));
    }
    if (content.endsWith(pageBreakMarker)) nodes.push(document.createElement('br'));
    this.editor.replaceChildren(...nodes);
  }

  private placeCursor(offset: number): void {
    const selection = window.getSelection();
    if (!selection) return;
    let remaining = offset;
    for (const [index, node] of Array.from(this.editor.childNodes).entries()) {
      const length = node.textContent?.length ?? 0;
      if (remaining <= length) {
        if (node.nodeType === Node.TEXT_NODE) selection.collapse(node, remaining);
        else selection.collapse(this.editor, index + (remaining ? 1 : 0));
        return;
      }
      remaining -= length;
    }
    selection.collapse(this.editor, this.editor.childNodes.length);
  }

  private renderStyle(): void {
    const font = this.style.get('font');
    const size = this.style.get('size');
    const color = this.style.get('color');
    const heading = this.style.get('heading');
    const alignment = this.style.get('alignment');
    const block = this.style.get('block');
    const supported: ParagraphStyle = {
      font: collaborationFonts.find(value => value === font) ?? '',
      size: typeof size === 'number' && Number.isInteger(size) && size >= 10 && size <= 48 ? size : 0,
      color: typeof color === 'string' && /^#[a-f0-9]{6}$/i.test(color) ? color : '',
      bold: this.style.get('bold') === true,
      italic: this.style.get('italic') === true,
      underline: this.style.get('underline') === true,
      strike: this.style.get('strike') === true,
      highlight: this.style.get('highlight') === true,
      heading: heading === 1 || heading === 2 || heading === 3 ? heading : 0,
      alignment: alignment === 'left' || alignment === 'center' || alignment === 'right' ? alignment : '',
      block: block === 'quote' || block === 'code' ? block : ''
    };
    this.editor.dataset['blockStyle'] = supported.block ?? '';
    this.editor.style.fontFamily = supported.font;
    const headingSize = [0, 30, 24, 20][supported.heading ?? 0];
    const fontSize = supported.size || headingSize;
    this.editor.style.fontSize = fontSize ? fontSize + 'px' : '';
    this.editor.style.color = supported.color;
    this.editor.style.fontWeight = supported.bold || supported.heading ? 'bold' : '';
    this.editor.style.fontStyle = supported.italic ? 'italic' : '';
    this.editor.style.textDecorationLine = [supported.underline ? 'underline' : '', supported.strike ? 'line-through' : ''].filter(Boolean).join(' ');
    this.editor.style.backgroundColor = supported.highlight ? '#fff3ad' : '';
    this.editor.style.textAlign = supported.alignment ?? '';
    this.metadata({ style: supported });
  }

  private queueUpdate(vector: Uint8Array): void {
    const update: PendingUpdate = { bytes: Y.encodeStateAsUpdate(this.state, vector) };
    this.queued.push(update);
    this.publishStatus();
    this.sendTimer ??= setTimeout(() => {
      this.sendTimer = undefined;
      this.flush();
    }, 150);
    void this.outbox.add(update.bytes).then(id => {
      update.storedId = id;
    }).catch(() => {
      update.storedId = null;
    }).finally(() => {
      if (this.destroyed) return;
      this.publishStatus();
      this.flush();
    });
  }

  private acknowledgeUpdates(): void {
    clearTimeout(this.responseTimer);
    const ids = this.inFlight.flatMap(update => typeof update.storedId === 'number' ? [update.storedId] : []);
    this.inFlight = [];
    // Yjs can replay the same update if the acknowledgement or the cleanup is interrupted.
    if (ids.length) void this.outbox.remove(ids).catch(() => {});
    this.publishStatus();
    this.flush();
  }

  private flush(): void {
    const socket = this.socket;
    if (!socket || !this.canSaveInWorkspace || this.inFlight.length || this.sendTimer) return;
    if (!this.queued.length) {
      if (this.checkpoint && !this.checkpoint.sent) {
        this.checkpoint.sent = true;
        socket.send(JSON.stringify({ checkpoint: this.checkpoint.id }));
      }
      return;
    }
    const batch: Uint8Array[] = [];
    let size = 0;
    for (const update of this.queued) {
      if (update.storedId === undefined || size + update.bytes.byteLength > maxMessageBytes) break;
      size += update.bytes.byteLength;
      batch.push(update.bytes);
    }
    if (!batch.length) {
      if (this.queued[0].bytes.byteLength > maxMessageBytes && this.queued[0].storedId !== undefined) {
        this.failure = 'Une modification dépasse la taille autorisée par le serveur.';
        this.finishCheckpoint(this.failure);
        this.disconnect();
        this.publishStatus();
      }
      return;
    }
    const bytes = Y.mergeUpdates(batch);
    const message = bytes.byteLength <= maxMessageBytes ? bytes : batch[0];
    this.inFlight = this.queued.splice(0, message === bytes ? batch.length : 1);
    socket.send(message);
    this.waitForReply();
  }

  setOnline(online: boolean): void {
    this.online = online;
    if (!online) this.connectionInterrupted();
    else this.reconnect();
  }

  reconnect(): void {
    if (this.destroyed || !this.online || this.socket) return;
    this.failure = '';
    clearTimeout(this.retryTimer);
    this.retryTimer = undefined;
    void this.connect();
  }

  private waitForReply(): void {
    clearTimeout(this.responseTimer);
    this.responseTimer = setTimeout(() => this.connectionInterrupted(), 35_000);
  }

  private connectionInterrupted(): void {
    this.disconnect();
    this.finishCheckpoint('La connexion de coédition a été interrompue avant la confirmation de l’enregistrement.');
    this.metadata({ presence: [] });
    this.scheduleRetry();
    this.publishStatus();
  }

  private scheduleRetry(): void {
    if (!this.online || this.destroyed || this.failure || this.retryTimer) return;
    this.retryTimer = setTimeout(() => {
      this.retryTimer = undefined;
      void this.connect();
    }, this.retryDelay);
    this.retryDelay = Math.min(2 * this.retryDelay, 15_000);
  }

  private disconnect(): void {
    clearTimeout(this.responseTimer);
    this.sessionReady = false;
    this.queued = [...this.inFlight, ...this.queued];
    this.inFlight = [];
    const socket = this.socket;
    this.socket = undefined;
    if (!socket) return;
    socket.onopen = null;
    socket.onclose = null;
    socket.onmessage = null;
    socket.close();
  }

  private publishStatus(): void {
    if (this.destroyed) return;
    const updates = [...this.inFlight, ...this.queued];
    const pending = updates.length > 0;
    const safelyStored = updates.every(update => typeof update.storedId === 'number');
    const connected = this.sessionReady && this.socket?.readyState === WebSocket.OPEN;
    let message = this.failure;
    if (!message && connected) {
      message = this.canEdit ? (pending ? 'Enregistrement automatique…' : 'Synchronisé avec l’espace') : 'Lecture seule';
    }
    if (!message) {
      if (!this.online) message = 'Hors ligne';
      else if (this.connecting || this.socket || !this.initialized) message = 'Connexion…';
      else message = 'Coédition indisponible · reconnexion automatique';
    }
    if (pending && (!connected || !this.canEdit)) {
      if (safelyStored) message += ' · modifications enregistrées sur cet appareil';
      else if (updates.some(update => update.storedId === null)) message += ' · sauvegarde locale impossible, gardez l’éditeur ouvert';
      else message += ' · sauvegarde locale en cours…';
    }
    this.status({ message, editable: this.canEdit, connected, pending, safelyStored });
  }

  destroy(): void {
    this.destroyed = true;
    clearTimeout(this.sendTimer);
    clearTimeout(this.retryTimer);
    this.finishCheckpoint('L’éditeur a été fermé avant la confirmation de l’enregistrement.');
    this.disconnect();
    this.state.destroy();
  }
}
