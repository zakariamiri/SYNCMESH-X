import { afterNextRender, Component, computed, DestroyRef, ElementRef, inject, Injector, SecurityContext, signal, viewChild } from '@angular/core';
import { DatePipe, NgTemplateOutlet, SlicePipe } from '@angular/common';
import { HttpErrorResponse, HttpEventType, HttpResponse } from '@angular/common/http';
import { DomSanitizer } from '@angular/platform-browser';
import { FormControl, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { filter, firstValueFrom, timeout } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { DocumentDraft, DocumentDrafts } from '../../core/documents/document-drafts';
import { DocumentComment, DocumentMemberPermission, DocumentRestriction, DocumentRevision, DocumentsApi, SharedDocument, SharedDocumentSummary } from '../../core/documents/documents-api';
import { Icon } from '../../shared/icon';
import { DashboardShell } from '../../shared/dashboard-shell';
import { FilesApi, StoredFile } from '../files/files-api';
import { ProjectContextStore } from '../projects/services/project-context.store';
import { WorkspaceService } from '../workspaces/services/workspace.service';
import { CollaborationChange, collaborationFonts, DocumentBlock, DocumentCollaboration, isFileId, ListKind, ParagraphStyle } from './document-collaboration';
import { exportDocument, type DocumentExportFormat, type DocumentExportResult } from './document-export';
import { createPageBreakElement, layoutEditorPages, pageBreakMarker, revealPageAfterBreak } from './document-page-break';
import { measureHistoryHighlight, type HistoryHighlight } from './document-history-highlight';
import { initials } from '../workspaces/models/workspace.model';

const draftDragType = 'application/x-meshx-draft';
const richContentPrefix = 'meshx-html:v1\n';
const checkpointContentPrefix = 'meshx-yjs:v1\n';
const projectImagePrefix = 'meshx-file:';
type LibraryRow = { kind: 'shared'; item: SharedDocumentSummary } | { kind: 'draft'; item: DocumentDraft };

@Component({
  selector: 'app-documents-page',
  imports: [Icon, FormsModule, ReactiveFormsModule, DashboardShell, DatePipe, NgTemplateOutlet, SlicePipe],
  providers: [FilesApi],
  templateUrl: './documents-page.html',
  styleUrls: ['./documents-page.css', './documents-dashboard.css', './documents-editor.css',
    './documents-editor-layout.css', './documents-library.css']
})
export class DocumentsPage {
  private readonly auth = inject(AuthService);
  private readonly storage = inject(DocumentDrafts);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  readonly routeDocumentId = this.route.snapshot.paramMap.get('documentId');
  readonly editorPage = this.routeDocumentId !== null;
  readonly collaborationMode = signal(this.route.snapshot.queryParamMap.get('coedit') === '1' && this.editorPage);
  readonly collaborationStatus = signal('Connexion…');
  readonly collaborationEditable = signal(false);
  readonly collaborationConnected = signal(false);
  private readonly collaborationChangesStored = signal(true);
  readonly collaborationFonts = collaborationFonts;
  readonly collaborationStyle = signal<ParagraphStyle>({ font: '', size: 0, color: '' });
  readonly documentBlocks = signal<DocumentBlock[]>([]);
  readonly exportFormats: readonly { format: DocumentExportFormat; label: string }[] = [
    { format: 'pdf', label: 'PDF (.pdf)' }, { format: 'docx', label: 'Word (.docx)' },
    { format: 'xlsx', label: 'Excel (.xlsx)' }, { format: 'txt', label: 'Texte (.txt)' }
  ];
  readonly exporting = signal(false);
  readonly exportFeedback = signal<{ message: string; error: boolean } | null>(null);
  private collaboration?: DocumentCollaboration;
  readonly reviewVisible = signal(true);
  readonly editorLoading = signal(this.editorPage);
  readonly workspaceId = this.routeParam('workspaceId');
  private readonly projectId = this.routeParam('projectId');
  private readonly project = inject(ProjectContextStore, { optional: true });
  readonly projectName = computed(() => this.project?.project()?.name);
  readonly workspaceName = computed(() => this.project?.workspace.current()?.name);
  private readonly scope = this.project?.scope() ?? (this.workspaceId && this.projectId
    ? { workspaceId: this.workspaceId, projectId: this.projectId } : undefined);
  private readonly dialogRef = viewChild<ElementRef<HTMLDialogElement>>('richDialog');
  private readonly editorRef = viewChild<ElementRef<HTMLElement>>('richEditor');
  private readonly api = inject(DocumentsApi);
  private readonly workspaces = inject(WorkspaceService);
  private readonly ownerNames = signal(new Map<string, string>());
  private readonly sanitizer = inject(DomSanitizer);
  readonly richEditing = signal(false);
  readonly pageCount = signal(1);
  readonly editorZoom = signal(100);
  readonly pdfPagination = signal<'pending' | 'ready' | 'unavailable'>('pending');
  private pageObserver?: ResizeObserver;
  private pageLayoutFrame = 0;
  private paginationTimer?: ReturnType<typeof setTimeout>;
  private currentPdf?: Promise<DocumentExportResult>;
  readonly editorTab = signal<'format' | 'insert' | 'references' | 'collaboration'>('format');
  readonly ribbonOptionsVisible = signal(false);
  readonly characterTools = [
    { command: 'bold', label: 'Gras', symbol: 'G' },
    { command: 'italic', label: 'Italique', symbol: 'I' },
    { command: 'underline', label: 'Souligné', symbol: 'S' },
    { command: 'strikeThrough', label: 'Barré', symbol: 'abc' },
    { command: 'subscript', label: 'Indice', symbol: 'x₂' },
    { command: 'superscript', label: 'Exposant', symbol: 'x²' }
  ];
  readonly activeFormats = signal<ReadonlySet<string>>(new Set());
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
  readonly imageUploading = signal(false);
  readonly projectImageUrls = signal<ReadonlyMap<string, string | null>>(new Map());
  private readonly imageLoads = new Map<string, Promise<string | null>>();
  private imageSession = 0;
  readonly selectedImage = signal<HTMLImageElement | null>(null);
  readonly imageBounds = signal<DOMRect | null>(null);
  readonly imageCorners = ['nw', 'ne', 'sw', 'se'] as const;
  private imageResize?: { x: number; y: number; width: number; height: number; pointerId: number };
  private insertionPoint?: Range;
  readonly outline = signal<{ title: string; level: number }[]>([]);
  readonly wordCount = signal(0);
  readonly characterCount = signal(0);
  readonly outlineVisible = signal(false);
  readonly sharedDocuments = signal<SharedDocumentSummary[]>([]);
  readonly sharedDocument = signal<SharedDocument | null>(null);
  readonly editPermissionUnavailable = computed(() => {
    const document = this.sharedDocument();
    return !!document && !document.archivedAt && typeof document.canEdit !== 'boolean';
  });
  readonly editorReadOnly = computed(() => {
    const current = this.sharedDocument();
    return current !== null && (current.canEdit !== true || !!current.archivedAt);
  });
  readonly sharedBusy = signal(false);
  readonly online = signal(navigator.onLine);
  readonly autosavePending = signal(false);
  private autosaveTimer?: ReturnType<typeof setTimeout>;
  readonly libraryLoading = signal(false);
  readonly sharedError = signal('');
  readonly sharedNotice = signal('');
  readonly libraryTab = signal<'all' | 'favorites' | 'shared' | 'drafts' | 'archived'>('all');
  readonly librarySort = signal<'recent' | 'name'>('recent');
  readonly libraryView = signal<'list' | 'grid'>('list');
  readonly actionRow = signal<LibraryRow | null>(null);
  readonly renameTitle = new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(255)] });
  readonly page = signal(1);
  readonly pageSize = 8;
  readonly sharedPreview = signal<SharedDocument | null>(null);
  readonly previewId = signal<string | null>(null);
  readonly reviewTab = signal<'comments' | 'history' | 'changes'>('comments');
  readonly connectedAuthors = signal<string[]>([]);
  readonly collaborationChanges = signal<CollaborationChange[]>([]);
  readonly selectedHistoryChange = signal<CollaborationChange | null>(null);
  readonly historyHighlight = signal<HistoryHighlight | null>(null);
  readonly historyLocationUnavailable = signal(false);
  readonly changeAuthor = signal('');
  readonly changeAuthors = computed(() => [...new Set(this.collaborationChanges().map(change => change.authorId))]);
  readonly visibleChanges = computed(() => this.collaborationChanges()
    .filter(change => !this.changeAuthor() || change.authorId === this.changeAuthor()).slice().reverse());
  readonly shareDocument = signal<SharedDocument | null>(null);
  readonly permissionSearch = signal('');
  readonly permissionLoading = signal(false);
  readonly permissionError = signal('');
  readonly permissions = signal<DocumentMemberPermission[]>([]);
  readonly visiblePermissions = computed(() => {
    const query = this.permissionSearch().trim().toLocaleLowerCase('fr');
    return this.permissions().filter(member => member.displayName?.toLocaleLowerCase('fr').includes(query) || !query);
  });
  readonly comments = signal<DocumentComment[]>([]);
  readonly rootComments = computed(() => this.comments().filter(comment => !comment.parentId));
  readonly commentFilter = signal<'all' | 'open' | 'resolved'>('all');
  readonly openCommentCount = computed(() => this.rootComments().filter(comment => !comment.resolvedAt).length);
  readonly visibleComments = computed(() => {
    const filter = this.commentFilter();
    return this.rootComments().filter(comment => filter === 'all' || (filter === 'resolved') === !!comment.resolvedAt);
  });
  readonly revisions = signal<DocumentRevision[]>([]);
  readonly revisionPreview = signal<DocumentRevision | null>(null);
  readonly commentText = signal('');
  readonly replyTo = signal<string | null>(null);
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
  readonly visibleSharedDocuments = computed(() => {
    const search = this.query().trim().toLocaleLowerCase('fr');
    return this.sharedDocuments().filter(document =>
      (!this.scope || document.projectId === this.scope.projectId) &&
      document.title.toLocaleLowerCase('fr').includes(search));
  });
  readonly libraryRows = computed(() => {
    const tab = this.libraryTab();
    const shared = tab === 'drafts' ? [] : this.visibleSharedDocuments()
      .filter(item => tab === 'archived' ? !!item.archivedAt : !item.archivedAt && (tab !== 'favorites' || item.favorite))
      .map(item => ({ kind: 'shared' as const, item }));
    const drafts = tab === 'all' || tab === 'drafts'
      ? this.visibleDrafts().map(item => ({ kind: 'draft' as const, item })) : [];
    return [...shared, ...drafts].sort((left, right) => {
      const byName = left.item.title.localeCompare(right.item.title, 'fr');
      if (this.librarySort() === 'name') return byName;
      const timestamp = (row: LibraryRow) => Date.parse(row.item.updatedAt ?? '') || 0;
      return timestamp(right) - timestamp(left) || byName;
    });
  });
  readonly selectedSharedRow = computed(() => this.sharedDocuments().find(item => item.id === this.sharedPreview()?.id));
  readonly editorDocumentSummary = computed(() => this.sharedDocuments().find(item => item.id === this.sharedDocument()?.id));
  readonly pageCountLibrary = computed(() => Math.max(1, Math.ceil(this.libraryRows().length / this.pageSize)));
  readonly currentPage = computed(() => Math.min(this.page(), this.pageCountLibrary()));
  readonly pageRows = computed(() => {
    const first = (this.currentPage() - 1) * this.pageSize;
    return this.libraryRows().slice(first, first + this.pageSize);
  });
  readonly userId = this.auth.user()?.id;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.collaboration?.destroy();
      this.resetProjectImages();
      this.pageObserver?.disconnect();
      cancelAnimationFrame(this.pageLayoutFrame);
      this.resetPagination();
      clearTimeout(this.autosaveTimer);
    });
    afterNextRender(() => {
      const id = this.routeDocumentId ?? this.route.snapshot.queryParamMap.get('document');
      const dialog = this.dialogRef()?.nativeElement;
      const editor = this.editorRef()?.nativeElement;
      if (id && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id) && dialog && editor) {
        if (this.editorPage) void this.loadEditorDocument(id, dialog, editor);
        else void this.navigateToEditor(id);
      } else if (this.editorPage) {
        this.editorLoading.set(false);
        this.sharedError.set('Ce document est introuvable.');
      }
    });
    if (!this.userId) return;
    try {
      this.drafts.set(this.storage.read(this.userId, this.scope));
      const requested = this.route?.snapshot.queryParamMap.get('draft');
      if (requested && this.drafts().some(draft => draft.id === requested)) this.activeId.set(requested);
    } catch {
      this.storageError.set('Les brouillons enregistrés dans ce navigateur sont illisibles.');
    }
    if (this.workspaceId) {
      void this.loadSharedDocuments();
      void firstValueFrom(this.workspaces.members(this.workspaceId)).then(members => {
        this.ownerNames.set(new Map(members.map(member => [member.userId, member.displayName])));
      }).catch(() => this.ownerNames.set(new Map()));
    }
  }

  ownerPresentation(ownerId: string | null | undefined) {
    if (!ownerId) return { label: 'Non renseigné' };
    const profileName = this.auth.user()?.user_metadata?.['full_name'];
    const name = this.ownerNames().get(ownerId)?.trim()
      || (ownerId === this.userId && typeof profileName === 'string' ? profileName.trim() : '');
    if (!name) return { label: ownerId === this.userId ? 'Vous' : 'Membre' };
    const parts = name.split(/\s+/);
    const surname = parts.at(-1);
    return {
      label: surname && parts.length > 1 ? `${parts[0]} ${Array.from(surname)[0].toLocaleUpperCase('fr')}.` : name,
      name,
      initials: initials(name),
      lavender: ownerId !== this.userId && Number.parseInt(ownerId.slice(-1), 16) % 3 === 0
    };
  }

  private documentsRoute(): string[] {
    if (!this.workspaceId) return ['/documents'];
    const workspace = ['/workspaces', this.workspaceId];
    return this.projectId
      ? [...workspace, 'projects', this.projectId, 'documents']
      : [...workspace, 'documents'];
  }

  navigateToEditor(id: string): Promise<boolean> {
    if (!this.workspaceId) return Promise.resolve(false);
    return this.router.navigate([...this.documentsRoute(), id, 'edit']);
  }

  returnToDocuments(): void {
    void this.router.navigate(this.documentsRoute());
  }

  async loadEditorDocument(id: string, dialog: HTMLDialogElement, editor: HTMLElement): Promise<void> {
    this.editorLoading.set(true);
    try {
      await this.openShared(id, dialog, editor);
    } finally {
      this.editorLoading.set(false);
    }
  }

  closeEditor(dialog: HTMLDialogElement): void {
    if (this.editorPage) this.returnToDocuments();
    else if (this.canCloseEditor()) dialog.close();
  }

  private routeParam(name: string): string | undefined {
    return this.route.snapshot.pathFromRoot.map(route => route.paramMap.get(name)).find(id => id !== null) ?? undefined;
  }

  open(draft?: DocumentDraft): void {
    this.clearSharedPreview();
    this.sharedDocument.set(null);
    this.sharedNotice.set('');
    this.sharedError.set('');
    this.activeId.set(draft?.id ?? null);
    this.title.set(draft?.title ?? '');
    this.content.set(draft?.content ?? '');
    this.editing.set(true);
  }

  clearSharedPreview(): void {
    this.previewId.set(null);
    this.sharedPreview.set(null);
  }

  async previewShared(id: string): Promise<void> {
    this.activeId.set(null);
    this.previewId.set(id);
    this.sharedPreview.set(null);
    this.sharedError.set('');
    try {
      const document = await this.api.read(id);
      if (this.previewId() === id) this.sharedPreview.set(document);
    } catch (error) {
      if (this.previewId() === id) {
        this.clearSharedPreview();
        this.showSharedError(error);
      }
    }
  }

  previewContent(document: SharedDocument): DocumentDraft {
    return this.asDraft(document);
  }

  beginRename(row: LibraryRow, dialog: HTMLDialogElement): void {
    this.actionRow.set(row);
    this.renameTitle.setValue(row.item.title);
    dialog.showModal();
  }

  async renameDocument(dialog: HTMLDialogElement): Promise<void> {
    const row = this.actionRow();
    const title = this.renameTitle.value.trim();
    if (!row || !title || this.renameTitle.invalid || this.sharedBusy()) return;
    const ok = await this.runLibraryAction(async () => {
      if (row.kind === 'draft') {
        this.saveLibraryDraft({ ...row.item, title });
        return;
      }
      const current = await this.api.read(row.item.id);
      const saved = await this.api.update(current.id, current.version, title, current.content);
      if (this.previewId() === saved.id) this.sharedPreview.set(saved);
      await this.loadSharedDocuments();
    });
    if (ok) dialog.close();
  }

  async duplicateDocument(row: LibraryRow): Promise<void> {
    const title = row.item.title.slice(0, 246) + ' (copie)';
    await this.runLibraryAction(async () => {
      if (row.kind === 'draft') {
        this.saveLibraryDraft({ ...row.item, id: crypto.randomUUID(), title });
        return;
      }
      const current = await this.api.read(row.item.id);
      const copy = await this.api.create(current.workspaceId, title, current.content, current.projectId ?? undefined);
      await this.loadSharedDocuments();
      await this.previewShared(copy.id);
    });
  }

  async removeDocument(row: LibraryRow): Promise<void> {
    const question = row.kind === 'draft'
      ? `Supprimer le brouillon « ${row.item.title} » de cet appareil ?`
      : `Archiver le document « ${row.item.title} » ?`;
    if (this.sharedBusy() || !window.confirm(question)) return;
    await this.runLibraryAction(async () => {
      if (row.kind === 'draft') {
        this.drafts.set(this.storage.remove(this.requireDraftUser(), row.item.id, this.scope));
        if (this.activeId() === row.item.id) this.activeId.set(null);
        return;
      }
      await this.api.archive(row.item.id);
      if (this.previewId() === row.item.id) this.clearSharedPreview();
      await this.loadSharedDocuments();
    });
  }

  private async runLibraryAction(action: () => Promise<void>): Promise<boolean> {
    if (this.sharedBusy() || this.editing()) return false;
    this.sharedBusy.set(true);
    this.sharedError.set('');
    try {
      await action();
      return true;
    } catch (error) {
      this.showSharedError(error);
      return false;
    } finally {
      this.sharedBusy.set(false);
    }
  }

  private requireDraftUser(): string {
    if (!this.userId || this.auth.user()?.id !== this.userId) {
      throw new Error('Reconnectez-vous pour modifier vos brouillons.');
    }
    return this.userId;
  }

  private saveLibraryDraft(draft: DocumentDraft): void {
    this.drafts.set(this.storage.save(this.requireDraftUser(), { ...draft, updatedAt: new Date().toISOString() }, this.scope));
  }

  async loadSharedDocuments(): Promise<void> {
    if (!this.workspaceId || this.libraryLoading()) return;
    this.libraryLoading.set(true);
    this.sharedError.set('');
    try {
      this.sharedDocuments.set(await this.api.list(this.workspaceId));
    } catch (error) {
      this.showSharedError(error);
    } finally {
      this.libraryLoading.set(false);
    }
  }

  async openShared(id: string, dialog: HTMLDialogElement, editor: HTMLElement): Promise<void> {
    if (this.editing() || this.sharedBusy()) return;
    this.sharedBusy.set(true);
    this.sharedError.set('');
    try {
      const document = await this.api.read(id);
      if (document.workspaceId !== this.workspaceId || (this.projectId && document.projectId !== this.projectId)) {
        throw new Error('Le document ne correspond pas à l’espace ou au projet ouvert.');
      }
      this.openRich(this.asDraft(document), dialog, editor);
      this.sharedDocument.set(document);
      const paragraph = document.content.startsWith(richContentPrefix)
        ? document.content.slice(richContentPrefix.length)
        : document.content;
      const supportsCollaboration = /^(?:<p>|<div>)?[^<>&\r\n]*(?:<\/p>|<\/div>)?$/.test(paragraph);
      this.collaborationMode.set(this.editorPage && !document.archivedAt
        && (this.route.snapshot.queryParamMap.get('coedit') === '1' || supportsCollaboration
          || document.content.startsWith(checkpointContentPrefix)));
      if (this.collaborationMode()) this.connectCollaboration(editor);
      else this.restoreProjectImages(editor, document);
      this.activeId.set(null);
      this.reviewTab.set(this.collaborationMode() ? 'changes' : this.editorPage ? 'history' : 'comments');
      this.comments.set([]);
      this.revisions.set([]);
      this.permissions.set([]);
      this.revisionPreview.set(null);
      this.replyTo.set(null);
      this.commentText.set('');
      await this.loadReview();
    } catch (error) {
      this.showSharedError(error);
    } finally {
      this.sharedBusy.set(false);
    }
  }

  private connectCollaboration(editor: HTMLElement): void {
    const document = this.sharedDocument();
    if (!document) return;
    const userId = this.auth.user()?.id;
    if (!userId) {
      this.collaborationStatus.set('Connexion de coédition indisponible');
      return;
    }
    this.collaboration = new DocumentCollaboration(editor, document.id, userId, async () => {
      const token = await this.auth.accessToken();
      if (this.auth.user()?.id !== userId) throw new Error('La session a changé.');
      return token;
    }, ({ message, editable, connected, pending, safelyStored }) => {
      this.collaborationStatus.set(message);
      this.collaborationEditable.set(editable);
      this.collaborationConnected.set(connected);
      this.autosavePending.set(pending);
      this.collaborationChangesStored.set(safelyStored);
      this.updateRichPreview(editor, false);
    }, message => {
      if (message.changes) this.collaborationChanges.set(message.changes);
      if (message.presence) this.connectedAuthors.set(message.presence);
      if (message.style) this.collaborationStyle.set(message.style);
      if (message.blocks) {
        this.documentBlocks.set(message.blocks);
        for (const block of message.blocks) {
          if (block.kind === 'image' && 'fileId' in block.source) void this.loadProjectImage(document, block.source.fileId);
        }
      }
    });
  }

  retryCollaboration(editor: HTMLElement): void {
    if (this.collaboration) this.collaboration.reconnect();
    else this.connectCollaboration(editor);
  }

  formatCollaborativeParagraph<K extends keyof ParagraphStyle>(key: K, value: ParagraphStyle[K]): void {
    this.collaboration?.format(key, value);
  }

  onEditorEnter(event: Event): void {
    if (!this.collaborationMode() || (event instanceof KeyboardEvent && event.isComposing)) return;
    event.preventDefault();
    this.collaboration?.insertLineBreak();
  }

  changeDayLabel(value: string): string {
    const date = new Date(value);
    const now = new Date();
    const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    if (date.toDateString() === now.toDateString()) return 'Aujourd’hui';
    if (date.toDateString() === yesterday.toDateString()) return 'Hier';
    return date.toLocaleDateString('fr-FR', { dateStyle: 'medium' });
  }

  showChangeHistory(editor: HTMLElement): void {
    this.reviewTab.set('changes');
    const changes = this.visibleChanges();
    this.selectedHistoryChange.set(changes.find(change => this.collaboration?.rangeForChange(change)) ?? changes[0] ?? null);
    this.refreshHistoryHighlight(editor, true);
  }

  selectHistoryChange(change: CollaborationChange, editor: HTMLElement): void {
    this.selectedHistoryChange.set(this.selectedHistoryChange()?.id === change.id ? null : change);
    this.refreshHistoryHighlight(editor, true);
  }

  filterChangeAuthor(authorId: string): void {
    this.changeAuthor.set(authorId);
    this.clearHistoryHighlight();
  }

  private clearHistoryHighlight(): void {
    this.selectedHistoryChange.set(null);
    this.historyHighlight.set(null);
    this.historyLocationUnavailable.set(false);
  }

  private refreshHistoryHighlight(editor: HTMLElement, reveal = false): void {
    const change = this.selectedHistoryChange();
    if (!change) {
      this.historyHighlight.set(null);
      this.historyLocationUnavailable.set(false);
      return;
    }
    const range = this.collaboration?.rangeForChange(change);
    const highlight = range ? measureHistoryHighlight(editor, range, change.authorId, reveal) : null;
    this.historyHighlight.set(highlight);
    this.historyLocationUnavailable.set(!highlight);
  }

  changeExcerpt(value: string): string {
    const withoutPageBreaks = value.replaceAll(pageBreakMarker, '');
    if (withoutPageBreaks.trim()) {
      return value.replaceAll(pageBreakMarker, ' [Saut de page] ').replace(/\s+/g, ' ').trim();
    }

    const lineBreaks = withoutPageBreaks.match(/\r\n|[\n\r\f\v\u2028\u2029]/g)?.length ?? 0;
    const tabs = withoutPageBreaks.match(/\t/g)?.length ?? 0;
    const spaces = withoutPageBreaks.replace(/[\n\r\f\v\t\u2028\u2029]/g, '').length;
    const pageBreaks = value.length - withoutPageBreaks.length;
    return [
      lineBreaks ? `${lineBreaks} ${lineBreaks === 1 ? 'retour à la ligne' : 'retours à la ligne'}` : '',
      pageBreaks ? `${pageBreaks} ${pageBreaks === 1 ? 'saut de page' : 'sauts de page'}` : '',
      spaces ? `${spaces} ${spaces === 1 ? 'espace' : 'espaces'}` : '',
      tabs ? `${tabs} ${tabs === 1 ? 'tabulation' : 'tabulations'}` : ''
    ].filter(Boolean).join(', ');
  }

  onEditorInput(editor: HTMLElement): void {
    if (this.collaborationMode()) {
      this.collaboration?.input();
      this.updateRichPreview(editor, false);
    } else {
      this.updateRichPreview(editor);
    }
  }

  closeExportMenuOnOutsideClick(event: Event, menu: HTMLDetailsElement): void {
    if (menu.open && !event.composedPath().includes(menu)) menu.open = false;
  }

  async exportEditor(editor: HTMLElement, format: DocumentExportFormat): Promise<void> {
    if (this.exporting()) return;
    const title = this.title().trim() || 'Document';
    this.exporting.set(true);
    this.exportFeedback.set(null);
    try {
      const { blob, omittedImages } = await (format === 'pdf' ? this.preparePdf(editor)
        : exportDocument(format, title, editor, this.documentBlocks()));
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      const fileName = title.replace(/[<>:"/\\|?*\x00-\x1f]/g, '-').replace(/[. ]+$/, '') || 'Document';
      link.download = `${fileName}.${format}`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      if (omittedImages) this.exportFeedback.set({ message: 'Les images indisponibles sont représentées par leur nom dans le fichier.', error: false });
    } catch {
      this.exportFeedback.set({ message: 'Impossible de générer le fichier. Réessaie l’export.', error: true });
    } finally {
      this.exporting.set(false);
    }
  }

  private preparePdf(editor: HTMLElement): Promise<DocumentExportResult> {
    if (this.currentPdf) return this.currentPdf;
    const result = exportDocument('pdf', this.title().trim() || 'Document', editor, this.documentBlocks());
    this.currentPdf = result;
    void result.then(({ pageCount }) => {
      if (this.currentPdf !== result) return;
      this.pageCount.set(pageCount ?? 1);
      this.pdfPagination.set('ready');
    }, () => {
      if (this.currentPdf !== result) return;
      this.currentPdf = undefined;
      this.pdfPagination.set('unavailable');
    });
    return result;
  }

  private resetPagination(): void {
    clearTimeout(this.paginationTimer);
    this.currentPdf = undefined;
    this.pdfPagination.set('pending');
  }

  private schedulePdfPagination(editor: HTMLElement): void {
    if (!this.richEditing()) return;
    this.resetPagination();
    this.paginationTimer = setTimeout(() => { void this.preparePdf(editor); }, 650);
  }

  updateEditorTitle(value: string, editor: HTMLElement): void {
    this.title.set(value);
    this.schedulePdfPagination(editor);
    this.scheduleAutosave(editor);
  }

  async copyDocumentLink(document = this.sharedDocument()): Promise<void> {
    if (!document) return;
    const path = this.router.serializeUrl(this.router.createUrlTree([...this.documentsRoute(), document.id, 'edit'],
      { queryParams: this.collaborationMode() ? { coedit: '1' } : {} }));
    const url = new URL(path, location.origin);
    this.sharedError.set('');
    try {
      await navigator.clipboard.writeText(url.href);
      this.sharedNotice.set('Lien copié. Les droits actuels du document s’appliquent.');
    } catch (error) {
      this.showSharedError(error);
    }
  }

  async openShare(dialog: HTMLDialogElement, document: SharedDocument | null): Promise<void> {
    if (!document || dialog.open) return;
    this.shareDocument.set(document);
    this.sharedNotice.set('');
    this.sharedError.set('');
    this.permissionSearch.set('');
    this.permissions.set([]);
    this.permissionError.set('');
    this.permissionLoading.set(true);
    dialog.showModal();
    try {
      const permissions = await this.api.permissions(document.id);
      if (this.shareDocument() === document) this.permissions.set(permissions);
    } catch (error) {
      if (this.shareDocument() === document) {
        this.permissionError.set(error instanceof Error ? error.message : 'Impossible de charger les accès.');
      }
    } finally {
      if (this.shareDocument() === document) this.permissionLoading.set(false);
    }
  }

  closeShare(): void {
    this.shareDocument.set(null);
    this.permissionLoading.set(false);
  }

  async publishDraft(): Promise<void> {
    if (!this.workspaceId || this.sharedBusy() || !this.title().trim()) return;
    this.sharedBusy.set(true);
    this.sharedError.set('');
    this.sharedNotice.set('');
    try {
      const saved = await this.api.create(this.workspaceId, this.title().trim(), this.content(), this.scope?.projectId);
      this.sharedNotice.set('Document enregistré dans l’espace : ' + saved.title);
      this.editing.set(false);
      await this.loadSharedDocuments();
    } catch (error) {
      this.showSharedError(error);
    } finally {
      this.sharedBusy.set(false);
    }
  }

  async toggleFavorite(document: SharedDocumentSummary): Promise<void> {
    if (this.sharedBusy()) return;
    this.sharedBusy.set(true);
    try {
      await this.api.favorite(document.id, !document.favorite);
      this.sharedDocuments.update(items => items.map(item => item.id === document.id
        ? { ...item, favorite: !item.favorite } : item));
    } catch (error) {
      this.showSharedError(error);
    } finally {
      this.sharedBusy.set(false);
    }
  }

  async loadReview(): Promise<void> {
    if (this.reviewTab() === 'changes') return;
    const id = this.sharedDocument()?.id;
    if (!id) return;
    try {
      if (this.reviewTab() === 'comments') {
        const comments = await this.api.comments(id);
        if (this.sharedDocument()?.id === id) this.comments.set(comments);
      } else {
        const revisions = await this.api.history(id);
        if (this.sharedDocument()?.id === id) this.revisions.set(revisions);
      }
    } catch (error) {
      if (this.sharedDocument()?.id === id) this.showSharedError(error);
    }
  }

  async changePermission(member: DocumentMemberPermission, restriction: DocumentRestriction): Promise<void> {
    const document = this.shareDocument();
    if (!document || this.sharedBusy() || member.restriction === restriction) return;
    this.sharedBusy.set(true);
    this.permissionError.set('');
    try {
      await this.api.setPermission(document.id, member.userId, restriction);
      if (this.shareDocument() === document) {
        this.permissions.update(items => items.map(item => item.userId === member.userId ? { ...item, restriction } : item));
      }
    } catch (error) {
      if (this.shareDocument() === document) {
        this.permissionError.set(error instanceof Error ? error.message : 'Impossible de modifier cet accès.');
      }
    } finally {
      this.sharedBusy.set(false);
    }
  }

  replies(parentId: string): DocumentComment[] {
    return this.comments().filter(comment => comment.parentId === parentId);
  }

  async postComment(): Promise<void> {
    const document = this.sharedDocument();
    const text = this.commentText().trim();
    if (!document || !text || this.sharedBusy()) return;
    this.sharedBusy.set(true);
    this.sharedError.set('');
    try {
      const comment = await this.api.comment(document.id, text, this.replyTo());
      this.comments.update(comments => [...comments, comment]);
      this.commentText.set('');
      this.replyTo.set(null);
    } catch (error) {
      this.showSharedError(error);
    } finally {
      this.sharedBusy.set(false);
    }
  }

  async resolveComment(id: string): Promise<void> {
    const document = this.sharedDocument();
    if (!document || this.sharedBusy()) return;
    this.sharedBusy.set(true);
    this.sharedError.set('');
    try {
      const updated = await this.api.resolve(document.id, id);
      this.comments.update(items => items.map(item => item.id === id ? updated : item));
      if (this.replyTo() === id) this.replyTo.set(null);
    } catch (error) {
      this.showSharedError(error);
    } finally {
      this.sharedBusy.set(false);
    }
  }

  async restoreRevision(revision: DocumentRevision, editor: HTMLElement): Promise<void> {
    const document = this.sharedDocument();
    if (!document || this.sharedBusy() || this.editorReadOnly()
        || !window.confirm('Restaurer cette version et remplacer les modifications en cours ?')) return;
    this.sharedBusy.set(true);
    this.sharedError.set('');
    try {
      const restored = await this.api.restore(document.id, revision.id, document.version);
      this.sharedDocument.set({ ...restored, canEdit: document.canEdit });
      this.title.set(restored.title);
      this.fillEditor(this.asDraft(restored), editor);
      this.restoreProjectImages(editor, restored);
      this.insertionPoint = undefined;
      this.clearImageSelection();
      this.updateRichPreview(editor, false);
      this.revisionPreview.set(null);
      await this.loadReview();
      await this.loadSharedDocuments();
      this.sharedNotice.set('Version restaurée.');
    } catch (error) {
      this.showSharedError(error);
    } finally {
      this.sharedBusy.set(false);
    }
  }

  private asDraft(document: SharedDocument): DocumentDraft {
    const html = this.contentHtml(document.content);
    return { id: document.id, title: document.title, content: html === null ? document.content : '',
      richHtml: html ?? undefined };
  }

  revisionHtml(revision: DocumentRevision): string | null {
    return this.contentHtml(revision.content);
  }

  private contentHtml(content: string): string | null {
    if (content.startsWith(checkpointContentPrefix)) {
      const lineEnd = content.indexOf('\n', checkpointContentPrefix.length);
      return lineEnd === -1 ? '' : content.slice(lineEnd + 1);
    }
    return content.startsWith(richContentPrefix) ? content.slice(richContentPrefix.length) : null;
  }

  revisionExcerpt(revision: DocumentRevision): string {
    const html = this.revisionHtml(revision);
    const template = document.createElement('template');
    if (html !== null) template.innerHTML = html;
    const content = (html === null ? revision.content : template.content.textContent ?? '').trim();
    if (!content) return html?.trim() ? 'Contenu sans texte' : 'Version vide';
    return content.length > 100 ? content.slice(0, 100) + '…' : content;
  }

  revisionChange(revision: DocumentRevision, newer: { content: string; title: string } | null) {
    if (!newer) return null;
    const plain = (value: string) => {
      const html = this.contentHtml(value);
      if (html === null) return value;
      const template = document.createElement('template');
      template.innerHTML = html;
      return template.content.textContent ?? '';
    };
    const before = plain(revision.content);
    const after = plain(newer.content);
    let start = 0;
    while (start < before.length && start < after.length && before[start] === after[start]) start++;
    let tail = 0;
    while (tail < before.length - start && tail < after.length - start
      && before[before.length - 1 - tail] === after[after.length - 1 - tail]) tail++;
    return { removed: before.slice(start, before.length - tail), added: after.slice(start, after.length - tail),
      oldTitle: revision.title !== newer.title ? revision.title : '', newTitle: revision.title !== newer.title ? newer.title : '' };
  }

  private showSharedError(error: unknown): void {
    this.sharedError.set(error instanceof Error ? error.message : 'Document Service est indisponible.');
  }

  openRich(draft: DocumentDraft, dialog: HTMLDialogElement, editor: HTMLElement): void {
    this.open(draft);
    this.richEditing.set(true);
    this.exportFeedback.set(null);
    this.editorTab.set('format');
    this.ribbonOptionsVisible.set(false);
    this.commentFilter.set('all');
    this.outlineVisible.set(false);
    this.reviewVisible.set(true);
    this.editorZoom.set(100);
    this.activeFormats.set(new Set());
    this.includeContents.set(draft.includeContents ?? false);
    this.insertError.set('');
    this.referenceText.set('');
    this.linkUrl.set('');
    this.imageUrl.set('');
    this.documentBlocks.set([]);
    this.clearHistoryHighlight();
    this.resetProjectImages();
    this.clearImageSelection();
    this.insertionPoint = undefined;
    this.fillEditor(draft, editor);
    if (this.editorPage) dialog.show();
    else dialog.showModal();
    this.pageObserver?.disconnect();
    const blocks = editor.parentElement?.querySelector<HTMLElement>('.document-blocks');
    this.pageObserver = new ResizeObserver(() => {
      this.schedulePageLayout(editor);
      this.schedulePdfPagination(editor);
    });
    this.pageObserver.observe(editor);
    if (blocks) this.pageObserver.observe(blocks);
    this.updateRichPreview(editor, false);
  }

  private fillEditor(draft: DocumentDraft, editor: HTMLElement): void {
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
      for (const marker of Array.from(editor.querySelectorAll<HTMLElement>('.document-page-break'))) {
        marker.contentEditable = 'false';
      }
    }
  }

  format(event: Event, editor: HTMLElement, command: string, value?: string): void {
    event.preventDefault();
    editor.focus();
    document.execCommand(command, false, value);
    this.rememberInsertion(editor);
    this.updateRichPreview(editor);
  }

  formatList(event: Event, editor: HTMLElement, kind: ListKind): void {
    if (this.collaborationMode()) {
      this.collaboration?.formatList(kind);
      return;
    }
    if (kind !== 'checklist') {
      this.format(event, editor, kind === 'numbered' ? 'insertOrderedList' : 'insertUnorderedList');
      return;
    }

    editor.focus();
    const currentItem = () => {
      const node = window.getSelection()?.anchorNode;
      const item = (node instanceof Element ? node : node?.parentElement)?.closest('li');
      return item && editor.contains(item) ? item : null;
    };
    const item = currentItem();
    if (item?.parentElement?.classList.contains('editor-checklist')) {
      item.classList.toggle('is-checked');
    } else {
      if (item?.parentElement?.tagName !== 'UL') document.execCommand('insertUnorderedList');
      currentItem()?.parentElement?.classList.add('editor-checklist');
    }
    this.rememberInsertion(editor);
    this.updateRichPreview(editor);
  }

  formatBlock(event: Event, editor: HTMLElement, block: 'quote' | 'code'): void {
    if (this.collaborationMode()) {
      this.formatCollaborativeParagraph('block', this.collaborationStyle().block === block ? '' : block);
      return;
    }
    this.format(event, editor, 'formatBlock', block === 'quote' ? 'blockquote' : 'pre');
  }

  openRibbonInsertion(editor: HTMLElement, kind: 'link' | 'table' | 'image'): void {
    this.rememberInsertion(editor);
    this.insertError.set('');
    this.editorTab.set('insert');
    afterNextRender(() => editor.closest('form')?.querySelector<HTMLElement>(`[data-insertion="${kind}"]`)?.focus(),
      { injector: this.injector });
  }

  clearRibbonFormatting(event: Event, editor: HTMLElement): void {
    if (this.collaborationMode()) this.collaboration?.clearFormatting();
    else this.format(event, editor, 'removeFormat');
    this.ribbonOptionsVisible.set(false);
  }

  formatCharacters(editor: HTMLElement, command: 'fontName' | 'fontSize' | 'foreColor' | 'formatBlock', value: string): void {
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

  updateRichPreview(editor: HTMLElement, changed = true): void {
    this.outline.set(this.readHeadings(editor));
    const cells = this.documentBlocks().flatMap(block => block.kind === 'table' ? block.cells.flat() : []);
    const text = [editor.innerText.replaceAll(pageBreakMarker, '\n'), ...cells].filter(Boolean).join(' ').trim();
    this.wordCount.set(text ? text.split(/\s+/).length : 0);
    this.characterCount.set(Array.from(text).length);
    this.schedulePageLayout(editor);
    this.schedulePdfPagination(editor);
    if (changed) this.scheduleAutosave(editor);
  }

  private schedulePageLayout(editor: HTMLElement): void {
    if (!this.richEditing()) return;
    cancelAnimationFrame(this.pageLayoutFrame);
    this.pageLayoutFrame = requestAnimationFrame(() => {
      layoutEditorPages(editor);
      if (this.selectedHistoryChange()) this.refreshHistoryHighlight(editor);
    });
  }

  changeZoom(delta: number): void {
    this.editorZoom.update(current => Math.max(70, Math.min(150, current + delta)));
    requestAnimationFrame(() => this.trackImageBounds());
    const editor = this.editorRef()?.nativeElement;
    if (editor) this.schedulePageLayout(editor);
  }

  connectionChanged(online: boolean, editor: HTMLElement): void {
    this.online.set(online);
    if (this.collaborationMode()) this.collaboration?.setOnline(online);
    else if (online && this.autosavePending()) this.scheduleAutosave(editor);
  }

  scheduleAutosave(editor: HTMLElement): void {
    if (this.collaborationMode()) return;
    if (!this.sharedDocument() || this.editorReadOnly()) return;
    this.autosavePending.set(true);
    clearTimeout(this.autosaveTimer);
    if (!this.online()) return;
    this.autosaveTimer = setTimeout(() => {
      if (this.sharedBusy()) {
        this.scheduleAutosave(editor);
      } else {
        void this.saveShared(editor);
      }
    }, 2500);
  }

  private readHeadings(editor: HTMLElement): { title: string; level: number }[] {
    return Array.from(editor.querySelectorAll('h2, h3, h4'), heading => ({
      title: (heading.textContent ?? '').trim(),
      level: Number(heading.tagName[1])
    }));
  }

  rememberInsertion(editor: HTMLElement): void {
    this.collaboration?.rememberSelection();
    const selection = window.getSelection();
    const range = selection?.rangeCount ? selection.getRangeAt(0) : undefined;
    if (range && editor.contains(range.commonAncestorContainer)) {
      this.insertionPoint = range.cloneRange();
      this.activeFormats.set(new Set(this.characterTools
        .filter(tool => document.queryCommandState(tool.command))
        .map(tool => tool.command)));
    }
  }

  highlightSelection(editor: HTMLElement): void {
    this.rememberInsertion(editor);
    const range = this.insertionPoint;
    if (!range || range.collapsed || !editor.contains(range.commonAncestorContainer)) return;
    const mark = document.createElement('mark');
    mark.append(range.cloneContents());
    this.insertElement(editor, mark);
  }

  private insertElement(editor: HTMLElement, element: HTMLElement, lineAfter = false): void {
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
    document.execCommand('insertHTML', false, element.outerHTML + (lineAfter ? '<br>' : ''));
    this.rememberInsertion(editor);
    this.updateRichPreview(editor);
  }

  insertTable(editor: HTMLElement, rows: number, columns: number): void {
    if (!Number.isInteger(rows) || !Number.isInteger(columns)
        || rows < 1 || rows > 30 || columns < 1 || columns > 12) {
      this.insertError.set('Choisissez de 1 à 30 lignes et de 1 à 12 colonnes.');
      return;
    }

    if (this.collaborationMode()) {
      if (this.collaboration?.insertTable(rows, columns)) this.revealInsertedBlock(editor);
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

    if (this.collaborationMode()) {
      this.collaboration?.insertText(url.href);
      this.linkUrl.set('');
      this.insertError.set('');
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
      if (url.protocol !== 'https:' || url.username || url.password || url.href.length > 2048) throw new Error();
    } catch {
      this.insertError.set('Saisissez une adresse HTTPS d’image ou un lien Google Images valide.');
      return;
    }

    if (this.collaborationMode()) {
      if (this.collaboration?.insertImage({ url: url.href }, 'Image insérée depuis le Web')) {
        this.imageUrl.set('');
        this.revealInsertedBlock(editor);
      }
      return;
    }

    const image = document.createElement('img');
    image.src = url.href;
    image.referrerPolicy = 'no-referrer';
    image.alt = 'Image insérée depuis le Web';
    this.insertElement(editor, image);
    this.imageUrl.set('');
    this.insertError.set('');
  }

  updateTableCell(id: string, row: number, column: number, value: string): void {
    this.collaboration?.updateTableCell(id, row, column, value);
  }

  removeDocumentBlock(id: string): void {
    if (this.selectedImage()?.dataset['blockId'] === id) this.clearImageSelection();
    this.collaboration?.removeBlock(id);
  }

  private revealInsertedBlock(editor: HTMLElement): void {
    this.insertError.set('');
    afterNextRender(() => editor.parentElement?.querySelector('.document-blocks > :last-child')
      ?.scrollIntoView({ block: 'nearest' }), { injector: this.injector });
  }

  selectImage(event: MouseEvent): void {
    const editable = this.collaborationMode() ? this.collaborationEditable() : !this.editorReadOnly();
    this.selectedImage.set(editable && event.target instanceof HTMLImageElement ? event.target : null);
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
    const blockId = image?.dataset['blockId'];
    const sheet = image?.closest<HTMLElement>(blockId ? '.rich-paper' : '.rich-sheet');
    if (!image || !sheet) return;
    const style = getComputedStyle(sheet);
    const available = sheet.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    image.width = Math.round(Math.max(32, Math.min(available, width * 100 / this.editorZoom())));
    this.trackImageBounds();
    if (blockId) {
      if (!this.imageResize) this.collaboration?.resizeImage(blockId, image.width);
    } else this.updateRichPreview(sheet);
  }

  finishImageResize(): void {
    const image = this.selectedImage();
    const blockId = image?.dataset['blockId'];
    if (this.imageResize && image && blockId) this.collaboration?.resizeImage(blockId, image.width);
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

  insertPageBreak(editor: HTMLElement): void {
    if (this.collaborationMode()) this.collaboration?.insertPageBreak();
    else this.insertElement(editor, createPageBreakElement(), true);
    layoutEditorPages(editor);
    revealPageAfterBreak(editor);
  }

  async insertImage(input: HTMLInputElement, editor: HTMLElement): Promise<void> {
    const file = input.files?.[0];
    input.value = '';
    if (!file || this.imageUploading()) return;
    this.insertError.set('');
    if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type) || file.size > 1_000_000) {
      this.insertError.set('Choisissez une image PNG, JPEG, WebP ou GIF de 1 Mo maximum.');
      return;
    }
    const shared = this.sharedDocument();
    if (shared) {
      await this.insertProjectImage(file, editor, shared);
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

  private async insertProjectImage(file: File, editor: HTMLElement, document: SharedDocument): Promise<void> {
    if (!this.online()) {
      this.insertError.set('Reconnectez-vous pour importer une image locale.');
      return;
    }
    if (!document.projectId) {
      this.insertError.set('L’import d’images locales est disponible dans les documents de projet. Vous pouvez insérer une adresse HTTPS ici.');
      return;
    }
    const files = this.injector.get(FilesApi);
    const scope = { workspaceId: document.workspaceId, projectId: document.projectId };
    const session = this.imageSession;
    let uploadedId: string | undefined;
    let inserted = false;
    this.imageUploading.set(true);
    try {
      const response = await firstValueFrom(files.upload(file, scope).pipe(
        filter((event): event is HttpResponse<StoredFile> => event.type === HttpEventType.Response),
        timeout(30_000)
      ));
      if (!isFileId(response.body?.id)) throw new Error('Le service de fichiers n’a pas renvoyé de référence valide.');
      uploadedId = response.body.id;
      if (session !== this.imageSession || this.editorReadOnly() || !this.richEditing()) {
        throw new Error('L’éditeur a été fermé ou les droits ont changé pendant l’import.');
      }
      if (this.collaborationMode()) {
        inserted = this.collaboration?.insertImage({ fileId: uploadedId }, file.name) ?? false;
        if (!inserted) throw new Error('La connexion de coédition est indisponible.');
        this.revealInsertedBlock(editor);
      } else {
        const image = window.document.createElement('img');
        image.alt = file.name;
        image.dataset['fileId'] = uploadedId;
        this.insertElement(editor, image);
        const added = editor.querySelector<HTMLImageElement>(`img[data-file-id="${uploadedId}"]`);
        if (!added) throw new Error('L’image n’a pas pu être insérée dans le document.');
        inserted = true;
        const src = await this.loadProjectImage(document, uploadedId);
        if (src && editor.contains(added)) added.src = src;
      }
    } catch (error) {
      let message = 'Le service de fichiers n’a pas pu importer l’image.';
      if (error instanceof HttpErrorResponse && (error.status === 401 || error.status === 403)) {
        message = 'Votre compte n’a pas accès à l’import de fichiers sur ce projet.';
      } else if (error instanceof Error && !(error instanceof HttpErrorResponse)) {
        message = error.message;
      }
      if (uploadedId && !inserted) {
        try {
          await firstValueFrom(files.delete(uploadedId, scope).pipe(timeout(10_000)));
        } catch {
          message += ' Le fichier téléversé est encore visible dans les fichiers du projet.';
        }
      }
      if (session === this.imageSession) this.insertError.set(message);
    } finally {
      if (session === this.imageSession) this.imageUploading.set(false);
    }
  }

  private loadProjectImage(document: SharedDocument, id: string): Promise<string | null> {
    if (!document.projectId) return Promise.resolve(null);
    const existing = this.imageLoads.get(id);
    if (existing) return existing;

    const session = this.imageSession;
    const scope = { workspaceId: document.workspaceId, projectId: document.projectId };
    const files = this.injector.get(FilesApi);
    const request = firstValueFrom(files.content(id, scope).pipe(timeout(15_000)))
      .then(blob => session === this.imageSession ? URL.createObjectURL(blob) : null, () => null)
      .then(url => {
        if (session === this.imageSession) this.projectImageUrls.update(images => new Map(images).set(id, url));
        return url;
      });
    this.imageLoads.set(id, request);
    return request;
  }

  private restoreProjectImages(editor: HTMLElement, document: SharedDocument): void {
    for (const image of Array.from(editor.querySelectorAll<HTMLImageElement>('img[title]'))) {
      if (!image.title.startsWith(projectImagePrefix)) continue;
      const id = image.title.slice(projectImagePrefix.length);
      if (!isFileId(id)) continue;
      image.dataset['fileId'] = id;
      image.removeAttribute('title');
      void this.loadProjectImage(document, id).then(src => {
        if (src && editor.contains(image)) image.src = src;
      });
    }
  }

  private resetProjectImages(): void {
    this.imageSession++;
    for (const src of this.projectImageUrls().values()) if (src) URL.revokeObjectURL(src);
    this.projectImageUrls.set(new Map());
    this.imageLoads.clear();
    this.imageUploading.set(false);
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
    const value = event.clipboardData?.getData('text/plain') ?? '';
    document.execCommand('insertText', false, this.collaborationMode() ? value.replace(/[\r\n]+/g, ' ') : value);
  }

  async saveRich(dialog: HTMLDialogElement, editor: HTMLElement): Promise<void> {
    if (this.collaborationMode()) {
      await this.saveCollaboration();
      return;
    }
    if (this.sharedDocument()) {
      await this.saveShared(editor);
      return;
    }
    const html = this.sanitizer.sanitize(SecurityContext.HTML, editor.innerHTML) ?? '';
    if (this.save(editor.innerText, html, this.includeContents())) dialog.close();
  }

  private async saveCollaboration(): Promise<void> {
    const collaboration = this.collaboration;
    const document = this.sharedDocument();
    if (!collaboration?.canSaveInWorkspace || !document || this.sharedBusy() || this.editorReadOnly() || this.imageUploading() || !this.online()) return;
    this.sharedBusy.set(true);
    this.sharedError.set('');
    this.sharedNotice.set('');
    try {
      await collaboration.saveInWorkspace();
      this.sharedNotice.set('Document enregistré dans l’espace.');
      if (this.reviewTab() === 'history') await this.loadReview();
    } catch (error) {
      this.showSharedError(error);
    } finally {
      this.sharedBusy.set(false);
    }
  }

  private async saveShared(editor: HTMLElement): Promise<void> {
    if (this.collaborationMode()) return;
    const document = this.sharedDocument();
    const title = this.title().trim();
    if (!document || this.sharedBusy() || !title || this.editorReadOnly()) return;
    clearTimeout(this.autosaveTimer);
    if (!this.online()) {
      this.autosavePending.set(true);
      return;
    }
    const content = editor.cloneNode(true) as HTMLElement;
    for (const image of Array.from(content.querySelectorAll<HTMLImageElement>('img[data-file-id]'))) {
      const id = image.dataset['fileId'];
      if (!isFileId(id)) continue;
      image.removeAttribute('src');
      image.removeAttribute('data-file-id');
      image.title = projectImagePrefix + id;
    }
    const html = this.sanitizer.sanitize(SecurityContext.HTML, content.innerHTML) ?? '';
    this.autosavePending.set(false);
    this.sharedBusy.set(true);
    this.sharedError.set('');
    this.sharedNotice.set('');
    try {
      const updated = await this.api.update(document.id, document.version, title, richContentPrefix + html);
      this.sharedDocument.set({ ...updated, canEdit: document.canEdit });
      if (this.reviewTab() === 'history') await this.loadReview();
      await this.loadSharedDocuments();
      this.sharedNotice.set('Document enregistré dans l’espace.');
    } catch (error) {
      this.autosavePending.set(true);
      this.showSharedError(error);
    } finally {
      this.sharedBusy.set(false);
    }
  }

  closeRich(): void {
    clearTimeout(this.autosaveTimer);
    this.autosavePending.set(false);
    this.pageObserver?.disconnect();
    cancelAnimationFrame(this.pageLayoutFrame);
    this.resetPagination();
    this.pageCount.set(1);
    this.clearHistoryHighlight();
    this.clearImageSelection();
    this.resetProjectImages();
    this.richEditing.set(false);
    this.editing.set(false);
    this.sharedDocument.set(null);
  }

  canCloseEditor(): boolean {
    return !this.sharedBusy() && !this.imageUploading() && (!this.hasUnsavedChanges()
      || window.confirm('Des modifications ne sont pas encore sauvegardées. Quitter l’éditeur ?'));
  }

  protectUnsavedChanges(event: BeforeUnloadEvent): void {
    if (this.hasUnsavedChanges()) {
      event.preventDefault();
      event.returnValue = true;
    }
  }

  private hasUnsavedChanges(): boolean {
    return this.autosavePending() && (!this.collaborationMode() || !this.collaborationChangesStored());
  }

  select(draft: DocumentDraft): void {
    this.clearSharedPreview();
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
    if (this.sharedBusy()) return false;
    const title = this.title().trim();
    if (!title || title.length > 255) return false;

    if (!this.userId || this.auth.user()?.id !== this.userId) {
      this.storageError.set('Reconnectez-vous pour enregistrer ce brouillon.');
      return false;
    }

    try {
      const id = this.activeId() ?? crypto.randomUUID();
      const draft = { id, title, content, richHtml, includeContents, updatedAt: new Date().toISOString() };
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
