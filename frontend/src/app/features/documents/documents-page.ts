import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { DocumentDraft, DocumentDrafts } from '../../core/documents/document-drafts';
import { Icon } from '../../shared/icon';
import { DashboardShell } from '../../shared/dashboard-shell';
import { ProjectContextStore } from '../projects/services/project-context.store';

const draftDragType = 'application/x-meshx-draft';

@Component({
  selector: 'app-documents-page',
  imports: [Icon, FormsModule, DashboardShell],
  templateUrl: './documents-page.html',
  styleUrl: './documents-page.css'
})
export class DocumentsPage {
  private readonly auth = inject(AuthService);
  private readonly storage = inject(DocumentDrafts);
  private readonly project = inject(ProjectContextStore, { optional: true });
  private readonly scope = this.project?.scope() ?? undefined;
  readonly drafts = signal<DocumentDraft[]>([]);
  readonly query = signal('');
  readonly activeId = signal<string | null>(null);
  readonly selected = computed(() => this.drafts().find(draft => draft.id === this.activeId()));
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
    if (!this.userId) return;
    try {
      this.drafts.set(this.storage.read(this.userId, this.scope));
    } catch {
      this.storageError.set('Les brouillons enregistrés dans ce navigateur sont illisibles.');
    }
  }

  open(draft?: DocumentDraft): void {
    this.activeId.set(draft?.id ?? null);
    this.title.set(draft?.title ?? '');
    this.content.set(draft?.content ?? '');
    this.editing.set(true);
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

  save(): void {
    const title = this.title().trim();
    if (!title || title.length > 255) return;

    if (!this.userId || this.auth.user()?.id !== this.userId) {
      this.storageError.set('Reconnectez-vous pour enregistrer ce brouillon.');
      return;
    }

    try {
      const id = this.activeId() ?? crypto.randomUUID();
      const draft = { id, title, content: this.content() };
      this.drafts.set(this.storage.save(this.userId, draft, this.scope));
      this.activeId.set(id);
      this.storageError.set('');
    } catch {
      this.storageError.set('Le navigateur n’a pas pu enregistrer le brouillon. Votre texte est toujours dans le formulaire.');
      return;
    }
    this.query.set('');
    this.editing.set(false);
  }

}
