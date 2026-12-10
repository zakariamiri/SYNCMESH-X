import { Component, computed, DestroyRef, inject, SecurityContext, signal } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { DocumentDraft, DocumentDrafts } from '../../core/documents/document-drafts';
import { DocumentsApi } from '../../core/documents/documents-api';
import { Icon } from '../../shared/icon';
import { DashboardShell } from '../../shared/dashboard-shell';
import { ProjectContextStore } from '../projects/services/project-context.store';

const draftDragType = 'application/x-meshx-draft';

@Component({
  selector: 'app-documents-page',
  imports: [Icon, FormsModule, DashboardShell],
  templateUrl: './documents-page.html',
  styleUrls: ['./documents-page.css', './documents-dashboard.css']
})
export class DocumentsPage {
  private readonly auth = inject(AuthService);
  private readonly storage = inject(DocumentDrafts);
  private readonly project = inject(ProjectContextStore, { optional: true });
  private readonly scope = this.project?.scope() ?? undefined;
  private readonly api = inject(DocumentsApi);
  private readonly route = inject(ActivatedRoute, { optional: true });
  private readonly sanitizer = inject(DomSanitizer);
  readonly richEditing = signal(false);
  readonly pageCount = signal(1);
  private pageObserver?: ResizeObserver;
  readonly editorTab = signal<'format' | 'insert' | 'references'>('format');
  readonly characterTools = [
    { command: 'bold', label: 'Gras', symbol: 'G' },
    { command: 'italic', label: 'Italique', symbol: 'I' },
    { command: 'underline', label: 'Souligné', symbol: 'S' },
    { command: 'strikeThrough', label: 'Barré', symbol: 'abc' },
    { command: 'subscript', label: 'Indice', symbol: 'x₂' },
    { command: 'superscript', label: 'Exposant', symbol: 'x²' }
  ];
  readonly paragraphStyles = [
    { tag: 'p', label: 'Paragraphe' },
    { tag: 'h2', label: 'Titre 1' },
    { tag: 'h3', label: 'Titre 2' },
    { tag: 'h4', label: 'Titre 3' }
  ];
  readonly fontSizes = [10, 13, 16, 18, 24, 32, 48];
  readonly includeContents = signal(false);
  readonly insertError = signal('');
  readonly referenceText = signal('');
  readonly linkUrl = signal('');
  readonly imageUrl = signal('');
  readonly selectedImage = signal<HTMLImageElement | null>(null);
  readonly imageBounds = signal<DOMRect | null>(null);
  readonly imageCorners = ['nw', 'ne', 'sw', 'se'] as const;
  private imageResize?: { x: number; y: number; width: number; height: number; pointerId: number };
  private insertionPoint?: Range;
  readonly outline = signal<{ title: string; level: number }[]>([]);
  readonly wordCount = signal(0);
  readonly testWorkspaceId = signal('');
  readonly testingAccess = signal(false);
  readonly accessResult = signal('');
  readonly drafts = signal<DocumentDraft[]>([]);
  readonly query = signal('');
  readonly activeId = signal<string | null>(null);
  readonly selected = computed(() => this.drafts().find(draft => draft.id === this.activeId()));
  readonly savedOutline = computed(() => {
    const draft = this.selected();
    if (!draft?.includeContents || !draft.richHtml) return [];
    return this.readHeadings(new DOMParser().parseFromString(draft.richHtml, 'text/html').body);
  });
  readonly title = signal('');
  readonly content = signal('');
  readonly editing = signal(false);
  readonly draggingDraft = signal(false);
  readonly overPreview = signal(false);
  readonly storageError = signal('');
  readonly visibleDrafts = computed(() => {
    const search = this.query().trim().toLocaleLowerCase('fr');
    return this.drafts().filter(draft => draft.title.toLocaleLowerCase('fr').includes(search));
  });
  private readonly userId = this.auth.user()?.id;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.pageObserver?.disconnect());
    if (!this.userId) return;
    try {
      this.drafts.set(this.storage.read(this.userId, this.scope));
      const requested = this.route?.snapshot.queryParamMap.get('draft');
      if (requested && this.drafts().some(draft => draft.id === requested)) this.activeId.set(requested);
    } catch {
      this.storageError.set('Les brouillons enregistrés dans ce navigateur sont illisibles.');
    }
  }

  open(draft?: DocumentDraft): void {
    this.accessResult.set('');
    this.activeId.set(draft?.id ?? null);
    this.title.set(draft?.title ?? '');
    this.content.set(draft?.content ?? '');
    this.editing.set(true);
  }

  openRich(draft: DocumentDraft, dialog: HTMLDialogElement, editor: HTMLElement): void {
    this.open(draft);
    this.richEditing.set(true);
    this.editorTab.set('format');
    this.includeContents.set(draft.includeContents ?? false);
    this.insertError.set('');
    this.referenceText.set('');
    this.linkUrl.set('');
    this.imageUrl.set('');
    this.clearImageSelection();
    this.insertionPoint = undefined;
    if (draft.richHtml === undefined) {
      const lines = draft.content.split(/\r?\n/).map(line => {
        const paragraph = document.createElement('div');
        if (line) paragraph.textContent = line;
        else paragraph.append(document.createElement('br'));
        return paragraph;
      });
      editor.replaceChildren(...lines);
    } else {
      editor.innerHTML = this.sanitizer.sanitize(SecurityContext.HTML, draft.richHtml) ?? '';
    }
    dialog.showModal();
    this.pageObserver?.disconnect();
    this.pageObserver = new ResizeObserver(() => {
      const pageHeightPx = 297 * 96 / 25.4;
      const marginsPx = 40 * 96 / 25.4;
      this.pageCount.set(Math.max(1, Math.ceil((editor.getBoundingClientRect().height + marginsPx) / pageHeightPx)));
    });
    this.pageObserver.observe(editor);
    this.updateRichPreview(editor);
  }

  format(event: Event, editor: HTMLElement, command: string, value?: string): void {
    event.preventDefault();
    editor.focus();
    document.execCommand(command, false, value);
    this.updateRichPreview(editor);
  }

  formatCharacters(editor: HTMLElement, command: 'fontName' | 'fontSize' | 'foreColor', value: string): void {
    if (!value) return;
    const range = this.insertionPoint;
    editor.focus();
    if (range && editor.contains(range.commonAncestorContainer)) {
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
    }
    document.execCommand('styleWithCSS', false, 'false');
    document.execCommand(command, false, value);
    this.rememberInsertion(editor);
    this.updateRichPreview(editor);
  }

  updateRichPreview(editor: HTMLElement): void {
    this.outline.set(this.readHeadings(editor));
    const text = editor.innerText.trim();
    this.wordCount.set(text ? text.split(/\s+/).length : 0);
  }

  private readHeadings(editor: HTMLElement): { title: string; level: number }[] {
    return Array.from(editor.querySelectorAll('h2, h3, h4'), heading => ({
      title: (heading.textContent ?? '').trim(),
      level: Number(heading.tagName[1])
    }));
  }

  rememberInsertion(editor: HTMLElement): void {
    const selection = window.getSelection();
    const range = selection?.rangeCount ? selection.getRangeAt(0) : undefined;
    if (range && editor.contains(range.commonAncestorContainer)) this.insertionPoint = range.cloneRange();
  }

  private insertElement(editor: HTMLElement, element: HTMLElement): void {
    this.rememberInsertion(editor);
    const range = this.insertionPoint;
    editor.focus();
    if (range && editor.contains(range.commonAncestorContainer)) {
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
    } else {
      window.getSelection()?.selectAllChildren(editor);
      window.getSelection()?.collapseToEnd();
    }
    document.execCommand('insertHTML', false, element.outerHTML);
    this.rememberInsertion(editor);
    this.updateRichPreview(editor);
  }

  insertTable(editor: HTMLElement, rows: number, columns: number): void {
    if (!Number.isInteger(rows) || !Number.isInteger(columns)
        || rows < 1 || rows > 30 || columns < 1 || columns > 12) {
      this.insertError.set('Choisissez de 1 à 30 lignes et de 1 à 12 colonnes.');
      return;
    }

    const table = document.createElement('table');
    for (let row = 0; row < rows; row++) {
      const line = table.insertRow();
      for (let column = 0; column < columns; column++) line.insertCell().append(document.createElement('br'));
    }
    this.insertError.set('');
    this.insertElement(editor, table);
  }

  insertLink(editor: HTMLElement): void {
    let url: URL;
    try {
      url = new URL(this.linkUrl().trim());
      if (!['https:', 'http:', 'mailto:'].includes(url.protocol)) throw new Error();
    } catch {
      this.insertError.set('Saisissez une adresse commençant par https://, http:// ou mailto:.');
      return;
    }

    this.rememberInsertion(editor);
    const link = document.createElement('a');
    link.href = url.href;
    link.textContent = this.insertionPoint?.toString().trim()
      || (url.href.length > 80 ? url.hostname || url.href : url.href);
    this.insertElement(editor, link);
    this.linkUrl.set('');
    this.insertError.set('');
  }

  insertImageFromUrl(editor: HTMLElement): void {
    let url: URL;
    try {
      url = new URL(this.imageUrl().trim());
      if (/^(www\.)?google\.(com|fr|be|ca|ch|co\.uk)$/i.test(url.hostname) && url.pathname === '/imgres') {
        url = new URL(url.searchParams.get('imgurl') ?? '');
      }
      if (url.protocol !== 'https:') throw new Error();
    } catch {
      this.insertError.set('Saisissez une adresse HTTPS d’image ou un lien Google Images valide.');
      return;
    }

    const image = document.createElement('img');
    image.src = url.href;
    image.alt = 'Image insérée depuis le Web';
    this.insertElement(editor, image);
    this.imageUrl.set('');
    this.insertError.set('');
  }

  selectImage(event: MouseEvent): void {
    this.selectedImage.set(event.target instanceof HTMLImageElement ? event.target : null);
    this.trackImageBounds();
  }

  trackImageBounds(): void {
    const image = this.selectedImage();
    const desk = image?.closest('.rich-desk')?.getBoundingClientRect();
    const bounds = image?.isConnected ? image.getBoundingClientRect() : undefined;
    this.imageBounds.set(bounds && desk && bounds.bottom > desk.top && bounds.top < desk.bottom
      && bounds.right > desk.left && bounds.left < desk.right ? bounds : null);
  }

  startImageResize(event: PointerEvent): void {
    const bounds = this.imageBounds();
    if (!bounds?.width || !bounds.height || event.button !== 0) return;
    event.preventDefault();
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    this.imageResize = { x: event.clientX, y: event.clientY, width: bounds.width,
      height: bounds.height, pointerId: event.pointerId };
  }

  resizeImage(event: PointerEvent, corner: string): void {
    const start = this.imageResize;
    const image = this.selectedImage();
    if (!start || !image?.isConnected || start.pointerId !== event.pointerId) return;
    const horizontal = (event.clientX - start.x) * (corner.endsWith('e') ? 1 : -1);
    const vertical = (event.clientY - start.y) * (corner.startsWith('s') ? 1 : -1);
    const width = start.width + (Math.abs(horizontal) >= Math.abs(vertical)
      ? horizontal : vertical * start.width / start.height);
    this.setImageWidth(width);
  }

  resizeImageWithKey(event: KeyboardEvent): void {
    const bounds = this.imageBounds();
    if (!bounds || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    const change = ['ArrowLeft', 'ArrowUp'].includes(event.key) ? -12 : 12;
    this.setImageWidth(bounds.width + change);
  }

  private setImageWidth(width: number): void {
    const image = this.selectedImage();
    const sheet = image?.closest<HTMLElement>('.rich-sheet');
    if (!image || !sheet) return;
    const style = getComputedStyle(sheet);
    const available = sheet.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    image.width = Math.round(Math.max(32, Math.min(available, width)));
    this.trackImageBounds();
  }

  finishImageResize(): void {
    this.imageResize = undefined;
  }

  clearImageSelection(): void {
    this.finishImageResize();
    this.selectedImage.set(null);
    this.imageBounds.set(null);
  }

  insertTextElement(editor: HTMLElement, text: string): void {
    if (!text) return;
    const element = document.createElement('span');
    element.textContent = text;
    this.insertElement(editor, element);
  }

  insertCurrentDate(editor: HTMLElement): void {
    this.insertTextElement(editor, new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long' }).format(new Date()));
  }

  insertSeparator(editor: HTMLElement): void {
    this.insertElement(editor, document.createElement('hr'));
  }

  insertImage(input: HTMLInputElement, editor: HTMLElement): void {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.insertError.set('');
    if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type) || file.size > 1_000_000) {
      this.insertError.set('Choisissez une image PNG, JPEG, WebP ou GIF de 1 Mo maximum.');
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => this.insertError.set('Impossible de lire cette image.');
    reader.onload = () => {
      if (!this.richEditing() || typeof reader.result !== 'string') return;
      const image = document.createElement('img');
      image.src = reader.result;
      image.alt = file.name;
      this.insertElement(editor, image);
    };
    reader.readAsDataURL(file);
  }

  insertCitation(editor: HTMLElement): void {
    const text = this.referenceText().trim();
    if (!text) return;
    const citation = document.createElement('cite');
    citation.textContent = `[${text}]`;
    this.insertElement(editor, citation);
    this.referenceText.set('');
  }

  jumpToHeading(editor: HTMLElement, index: number): void {
    editor.querySelectorAll('h2, h3, h4')[index]?.scrollIntoView({ block: 'center' });
  }

  pasteText(event: ClipboardEvent): void {
    event.preventDefault();
    document.execCommand('insertText', false, event.clipboardData?.getData('text/plain') ?? '');
  }

  saveRich(dialog: HTMLDialogElement, editor: HTMLElement): void {
    const html = this.sanitizer.sanitize(SecurityContext.HTML, editor.innerHTML) ?? '';
    if (this.save(editor.innerText, html, this.includeContents())) dialog.close();
  }

  closeRich(): void {
    this.pageObserver?.disconnect();
    this.pageCount.set(1);
    this.clearImageSelection();
    this.richEditing.set(false);
    this.editing.set(false);
  }

  async testSharedCreation(): Promise<void> {
    const title = this.title().trim();
    const workspaceId = this.testWorkspaceId().trim();
    if (this.testingAccess() || !title) return;
    if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(workspaceId)) {
      this.accessResult.set('Saisissez un UUID d’espace valide.');
      return;
    }
    this.testingAccess.set(true);
    this.accessResult.set('');
    try {
      const status = await this.api.create(workspaceId, title, this.content());
      const messages: Record<number, string> = {
        201: '201 — Document enregistré dans l’espace.',
        401: '401 — Reconnectez-vous pour continuer.',
        403: '403 — Votre compte ne peut pas créer de document dans cet espace.',
        503: '503 — La vérification des droits est indisponible. Le document n’a pas été enregistré.'
      };
      this.accessResult.set(messages[status] ?? `Document Service a répondu HTTP ${status}.`);
    } catch {
      this.accessResult.set('Impossible de vérifier la session ou de joindre Document Service.');
    } finally {
      this.testingAccess.set(false);
    }
  }

  select(draft: DocumentDraft): void {
    this.activeId.set(draft.id);
    this.editing.set(false);
  }

  startDrag(event: DragEvent, draft: DocumentDraft): void {
    if (this.editing() || !event.dataTransfer) {
      event.preventDefault();
      return;
    }
    event.dataTransfer.setData(draftDragType, draft.id);
    event.dataTransfer.effectAllowed = 'copy';
    this.draggingDraft.set(true);
  }

  endDrag(): void {
    this.draggingDraft.set(false);
    this.overPreview.set(false);
  }

  allowDrop(event: DragEvent): void {
    if (this.editing() || !this.draggingDraft() || !event.dataTransfer?.types.includes(draftDragType)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
    this.overPreview.set(true);
  }

  leavePreview(event: DragEvent): void {
    const panel = event.currentTarget;
    const nextTarget = event.relatedTarget;
    if (panel instanceof Node && nextTarget instanceof Node && panel.contains(nextTarget)) return;
    this.overPreview.set(false);
  }

  dropDraft(event: DragEvent): void {
    if (this.editing() || !this.draggingDraft()) return;
    event.preventDefault();
    const draftId = event.dataTransfer?.getData(draftDragType);
    const draft = this.drafts().find(item => item.id === draftId);
    if (draft) this.select(draft);
    this.endDrag();
  }

  save(content = this.content(), richHtml?: string, includeContents?: boolean): boolean {
    const title = this.title().trim();
    if (!title || title.length > 255) return false;

    if (!this.userId || this.auth.user()?.id !== this.userId) {
      this.storageError.set('Reconnectez-vous pour enregistrer ce brouillon.');
      return false;
    }

    try {
      const id = this.activeId() ?? crypto.randomUUID();
      const draft = { id, title, content, richHtml, includeContents };
      this.drafts.set(this.storage.save(this.userId, draft, this.scope));
      this.activeId.set(id);
      this.storageError.set('');
    } catch {
      this.storageError.set('Le navigateur n’a pas pu enregistrer le brouillon. Votre texte est toujours dans le formulaire.');
      return false;
    }
    this.query.set('');
    this.editing.set(false);
    return true;
  }

}
