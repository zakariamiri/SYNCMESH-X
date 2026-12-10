import { HttpErrorResponse, HttpEventType, HttpResponse } from '@angular/common/http';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { Subject, filter, firstValueFrom, takeUntil, tap } from 'rxjs';
import { Icon } from '../../shared/icon';
import { Sidebar } from '../../shared/sidebar';
import { AuthService } from '../../core/auth/auth.service';
import { ProjectContextStore } from '../projects/services/project-context.store';
import { FileShare, FilesApi, StoredFile, TrashedFile } from './files-api';

const maxFileSize = 10 * 1024 * 1024;
const userIdPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

const categories = [
  { label: 'Documents', icon: 'document', tone: 'document', extensions: ['pdf', 'txt', 'doc', 'docx', 'odt', 'ppt', 'pptx'] },
  { label: 'Images', icon: 'image', tone: 'image', extensions: ['png', 'jpeg', 'jpg', 'webp', 'gif', 'svg'] },
  { label: 'Audio et vidéo', icon: 'audio', tone: 'media', extensions: ['mp3', 'wav', 'ogg', 'mp4', 'webm', 'm4a', 'mov'] },
  { label: 'Tableurs', icon: 'table', tone: 'table', extensions: ['xls', 'xlsx', 'csv', 'ods'] }
] as const;

const otherFile = { icon: 'attachment', tone: 'other' } as const;
const byName = new Intl.Collator('fr', { numeric: true, sensitivity: 'base' });
const bySize = new Intl.NumberFormat('fr', { maximumFractionDigits: 1 });
const previewFormats: Readonly<Record<string, { kind: 'image' | 'audio' | 'video' | 'pdf' | 'text'; mime: string }>> = {
  PNG: { kind: 'image', mime: 'image/png' },
  JPG: { kind: 'image', mime: 'image/jpeg' },
  JPEG: { kind: 'image', mime: 'image/jpeg' },
  WEBP: { kind: 'image', mime: 'image/webp' },
  MP3: { kind: 'audio', mime: 'audio/mpeg' },
  WAV: { kind: 'audio', mime: 'audio/wav' },
  MP4: { kind: 'video', mime: 'video/mp4' },
  PDF: { kind: 'pdf', mime: 'application/pdf' },
  TXT: { kind: 'text', mime: 'text/plain' }
};

const uploadErrors: Partial<Record<number, string>> = {
  400: 'Le fichier est vide ou invalide.',
  401: 'Votre session a expiré. Reconnectez-vous pour accéder à vos fichiers.',
  403: 'Vous n’avez pas accès aux fichiers de ce projet.',
  409: 'Ce projet est archivé.',
  413: 'Le fichier dépasse la limite de 10 Mo.',
  502: 'Le stockage a refusé le dépôt ou ne répond pas.',
  503: 'Le stockage des fichiers est indisponible ou en attente de configuration.'
};

@Component({
  selector: 'app-files-page',
  imports: [DatePipe, NgTemplateOutlet, Icon, Sidebar],
  providers: [FilesApi],
  templateUrl: './files-page.html',
  styleUrls: ['./files-page.css', './files-dashboard.css']
})
export class FilesPage {
  private readonly api = inject(FilesApi);
  readonly projectContext = inject(ProjectContextStore, { optional: true });
  private readonly auth = inject(AuthService);
  private readonly lifetime = inject(DestroyRef);
  private readonly cancelUpload = new Subject<void>();
  private readonly previewClosed = new Subject<void>();
  private readonly sanitizer = inject(DomSanitizer);
  private previewObjectUrl: string | null = null;
  private previewRequest = 0;
  readonly previewFile = signal<StoredFile | null>(null);
  readonly previewLoading = signal(false);
  readonly previewError = signal('');
  readonly downloadError = signal('');
  readonly downloadingId = signal<string | null>(null);
  readonly preview = signal<{ kind: 'image' | 'audio' | 'video'; url: string }
    | { kind: 'pdf'; url: SafeResourceUrl }
    | { kind: 'text'; content: string } | null>(null);
  readonly selected = signal<File[]>([]);
  readonly uploading = signal(false);
  readonly progress = signal<{ current: number; total: number; filename: string; percent: number; overall: number } | null>(null);
  readonly dragging = signal(false);
  readonly error = signal('');
  readonly notice = signal('');
  readonly files = signal<StoredFile[]>([]);
  readonly loadingFiles = signal(false);
  readonly listError = signal('');
  readonly fileToDelete = signal<{ id: string; originalFilename: string; permanent: boolean } | null>(null);
  readonly deleting = signal(false);
  readonly deleteError = signal('');
  readonly showTrash = signal(false);
  readonly trashFiles = signal<TrashedFile[]>([]);
  readonly loadingTrash = signal(false);
  readonly trashError = signal('');
  readonly sharedOnly = signal(false);
  readonly myUserId = computed(() => this.auth.user()?.id ?? '');
  readonly sharingFile = signal<StoredFile | null>(null);
  readonly shareRecipients = signal<FileShare[]>([]);
  readonly shareBusy = signal(false);
  readonly shareError = signal('');
  readonly shareNotice = signal('');
  readonly restoringId = signal<string | null>(null);
  readonly query = signal('');
  readonly category = signal<string | null>(null);
  readonly view = signal<'grid' | 'list'>('grid');
  readonly sort = signal<'name' | 'size' | 'recent'>('recent');
  readonly categories = categories;
  readonly storedSize = computed(() => this.files().reduce((total, file) => total + (file.shared && !this.projectContext ? 0 : file.size), 0));
  readonly visibleTrash = computed(() => {
    const query = this.query().trim().toLocaleLowerCase('fr');
    return this.trashFiles().filter(file => file.originalFilename.toLocaleLowerCase('fr').includes(query) ||
      file.id.includes(query));
  });
  readonly storageDetails = computed(() => {
    const totals = new Map<string, number>();
    for (const file of this.files()) {
      if (file.shared && !this.projectContext) continue;
      const tone = this.kind(file.originalFilename).tone;
      totals.set(tone, (totals.get(tone) ?? 0) + file.size);
    }
    return [...categories, { tone: 'other', label: 'Autres fichiers' }]
      .map(item => ({ label: item.label, size: totals.get(item.tone) ?? 0 }))
      .filter(item => item.size > 0);
  });
  readonly visibleFiles = computed(() => {
    const query = this.query().trim().toLocaleLowerCase('fr');
    const category = this.category();
    const sort = this.sort();
    const sharedOnly = this.sharedOnly();
    return this.files()
      .filter(file => (!sharedOnly || file.shared) && (!category || this.kind(file.originalFilename).tone === category) &&
        (file.originalFilename.toLocaleLowerCase('fr').includes(query) || file.id.includes(query)))
      .sort((a, b) => {
        if (sort === 'size' && a.size !== b.size) return b.size - a.size;
        if (sort === 'recent' && a.modifiedAt !== b.modifiedAt) {
          return (b.modifiedAt ?? '').localeCompare(a.modifiedAt ?? '');
        }
        return byName.compare(a.originalFilename, b.originalFilename);
      });
  });

  constructor() {
    this.lifetime.onDestroy(() => this.clearPreview());
    void this.loadFiles();
  }

  async openSharing(file: StoredFile, dialog: HTMLDialogElement): Promise<void> {
    if (file.shared || this.shareBusy()) return;
    this.sharingFile.set(file);
    this.shareRecipients.set([]);
    this.shareError.set('');
    this.shareNotice.set('');
    dialog.showModal();
    await this.loadShares(file.id);
  }

  async addRecipient(input: HTMLInputElement): Promise<void> {
    const file = this.sharingFile();
    if (!file || this.shareBusy()) return;
    const recipient = input.value.trim();
    this.shareNotice.set('');
    if (!userIdPattern.test(recipient) || recipient.toLowerCase() === this.myUserId().toLowerCase()) {
      this.shareError.set('Saisissez l’identifiant Supabase d’un autre utilisateur.');
      return;
    }
    this.shareBusy.set(true);
    this.shareError.set('');
    try {
      await firstValueFrom(this.api.share(file.id, recipient).pipe(takeUntilDestroyed(this.lifetime)), { defaultValue: null });
      if (this.lifetime.destroyed) return;
      input.value = '';
      this.shareNotice.set('Accès accordé au destinataire.');
      await this.loadShares(file.id);
    } catch (error) {
      this.shareError.set(error instanceof HttpErrorResponse && error.status === 400
        ? 'Ce destinataire est inconnu ou invalide.'
        : this.errorMessage(error, 'Impossible de partager ce fichier.'));
    } finally {
      this.shareBusy.set(false);
    }
  }

  async revokeRecipient(recipient: string): Promise<void> {
    const file = this.sharingFile();
    if (!file || this.shareBusy()) return;
    this.shareBusy.set(true);
    this.shareError.set('');
    this.shareNotice.set('');
    try {
      await firstValueFrom(this.api.revokeShare(file.id, recipient).pipe(takeUntilDestroyed(this.lifetime)), { defaultValue: null });
      if (this.lifetime.destroyed) return;
      this.shareRecipients.update(shares => shares.filter(share => share.recipientId !== recipient));
      this.shareNotice.set('Accès retiré.');
    } catch (error) {
      this.shareError.set(this.errorMessage(error, 'Impossible de retirer cet accès.'));
    } finally {
      this.shareBusy.set(false);
    }
  }

  private async loadShares(fileId: string): Promise<void> {
    this.shareBusy.set(true);
    try {
      const shares = await firstValueFrom(this.api.shares(fileId).pipe(takeUntilDestroyed(this.lifetime)), { defaultValue: null });
      if (shares) this.shareRecipients.set(shares);
    } catch (error) {
      this.shareError.set(this.errorMessage(error, 'Impossible de charger les destinataires.'));
    } finally {
      this.shareBusy.set(false);
    }
  }

  readonly renameTarget = signal<StoredFile | null>(null);
  readonly renaming = signal(false);
  readonly renameError = signal('');

  openRename(file: StoredFile, dialog: HTMLDialogElement, input: HTMLInputElement): void {
    this.renameTarget.set(file);
    this.renameError.set('');
    input.value = file.originalFilename;
    dialog.showModal();
    input.select();
  }

  async renameFile(dialog: HTMLDialogElement, input: HTMLInputElement): Promise<void> {
    const file = this.renameTarget();
    if (!file || this.renaming()) return;
    const filename = input.value.trim();
    if (!filename) {
      this.renameError.set('Saisissez un nom de fichier.');
      return;
    }
    this.renaming.set(true);
    this.renameError.set('');
    try {
      await firstValueFrom(this.api.rename(file.id, filename).pipe(takeUntilDestroyed(this.lifetime)), { defaultValue: null });
      if (this.lifetime.destroyed) return;
      dialog.close();
      await this.loadFiles();
    } catch (error) {
      this.renameError.set(this.errorMessage(error, 'Impossible de renommer ce fichier.'));
    } finally {
      this.renaming.set(false);
    }
  }

  requestDeletion(file: StoredFile | TrashedFile, dialog: HTMLDialogElement, permanent = false): void {
    this.fileToDelete.set({ id: file.id, originalFilename: file.originalFilename, permanent });
    this.deleteError.set('');
    dialog.showModal();
  }

  async deleteFile(dialog: HTMLDialogElement): Promise<void> {
    const file = this.fileToDelete();
    if (!file || this.deleting()) return;

    this.deleting.set(true);
    this.deleteError.set('');
    try {
      const request = file.permanent ? this.api.purge(file.id) : this.api.delete(file.id);
      await firstValueFrom(request.pipe(takeUntilDestroyed(this.lifetime)), { defaultValue: null });
      if (this.lifetime.destroyed) return;
      if (file.permanent) {
        this.trashFiles.update(files => files.filter(item => item.id !== file.id));
        this.notice.set(`« ${file.originalFilename} » a été supprimé définitivement.`);
      } else {
        this.files.update(files => files.filter(item => item.id !== file.id));
        this.notice.set(`« ${file.originalFilename} » a été placé dans la corbeille.`);
      }
      dialog.close();
    } catch (error) {
      this.deleteError.set(file.permanent && error instanceof HttpErrorResponse && error.status === 409
        ? 'La suppression définitive est indisponible pour ce fichier. Actualisez la corbeille.'
        : this.errorMessage(error, 'Impossible de supprimer ce fichier.'));
    } finally {
      this.deleting.set(false);
    }
  }

  switchLibrary(trash: boolean): void {
    this.showTrash.set(trash);
    if (trash) void this.loadTrash();
    else void this.loadFiles();
  }

  async loadTrash(): Promise<void> {
    if (this.loadingTrash()) return;
    this.loadingTrash.set(true);
    this.trashError.set('');
    try {
      const files = await firstValueFrom(this.api.trash().pipe(takeUntilDestroyed(this.lifetime)), { defaultValue: null });
      if (files) this.trashFiles.set(files);
    } catch (error) {
      this.trashError.set(this.errorMessage(error, 'Impossible de charger la corbeille.'));
    } finally {
      this.loadingTrash.set(false);
    }
  }

  async restoreFile(file: TrashedFile): Promise<void> {
    if (this.restoringId()) return;
    this.restoringId.set(file.id);
    this.trashError.set('');
    try {
      await firstValueFrom(this.api.restore(file.id).pipe(takeUntilDestroyed(this.lifetime)), { defaultValue: null });
      if (this.lifetime.destroyed) return;
      this.trashFiles.update(files => files.filter(item => item.id !== file.id));
      this.notice.set(`« ${file.originalFilename} » a été restauré.`);
      await this.loadFiles();
    } catch (error) {
      this.trashError.set(this.errorMessage(error, 'Impossible de restaurer ce fichier.'));
    } finally {
      this.restoringId.set(null);
    }
  }

  canPreview(file: StoredFile): boolean {
    return file.size <= maxFileSize && Object.hasOwn(previewFormats, this.extension(file.originalFilename));
  }

  async download(file: StoredFile): Promise<void> {
    if (this.downloadingId()) return;
    this.downloadingId.set(file.id);
    this.downloadError.set('');
    try {
      const blob = await firstValueFrom(this.api.content(file.id).pipe(takeUntilDestroyed(this.lifetime)), { defaultValue: null });
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = file.originalFilename;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (error) {
      this.downloadError.set(this.errorMessage(error, 'Impossible de télécharger ce fichier.'));
    } finally {
      this.downloadingId.set(null);
    }
  }

  async openPreview(file: StoredFile, dialog: HTMLDialogElement): Promise<void> {
    if (!this.canPreview(file)) return;
    this.clearPreview();
    this.downloadError.set('');
    const request = this.previewRequest;
    const format = previewFormats[this.extension(file.originalFilename)];
    this.previewFile.set(file);
    this.previewLoading.set(true);
    if (!dialog.open) dialog.showModal();

    try {
      const blob = await firstValueFrom(this.api.content(file.id).pipe(
        takeUntil(this.previewClosed), takeUntilDestroyed(this.lifetime)
      ), { defaultValue: null });
      if (!blob || request !== this.previewRequest) return;
      if (format.kind === 'text') {
        const content = await blob.text();
        if (request === this.previewRequest) this.preview.set({ kind: 'text', content });
        return;
      }
      const url = URL.createObjectURL(blob.slice(0, blob.size, format.mime));
      this.previewObjectUrl = url;
      this.preview.set(format.kind === 'pdf' ? { kind: 'pdf', url: this.sanitizer.bypassSecurityTrustResourceUrl(url) }
        : { kind: format.kind, url });
    } catch (error) {
      if (request === this.previewRequest) this.previewError.set(this.errorMessage(error, 'Impossible de prévisualiser ce fichier.'));
    } finally {
      if (request === this.previewRequest) this.previewLoading.set(false);
    }
  }

  clearPreview(): void {
    this.previewRequest++;
    this.previewClosed.next();
    if (this.previewObjectUrl) URL.revokeObjectURL(this.previewObjectUrl);
    this.previewObjectUrl = null;
    this.previewFile.set(null);
    this.preview.set(null);
    this.previewLoading.set(false);
    this.previewError.set('');
  }

  async loadFiles(): Promise<void> {
    if (this.loadingFiles()) return;
    this.loadingFiles.set(true);
    this.listError.set('');

    try {
      const files = await firstValueFrom(this.api.list().pipe(takeUntilDestroyed(this.lifetime)), { defaultValue: null });
      if (files) this.files.set(files);
    } catch (error) {
      this.listError.set(this.errorMessage(error, 'Impossible de charger les fichiers.'));
    } finally {
      this.loadingFiles.set(false);
    }
  }

  choose(input: HTMLInputElement): void {
    if (input.files?.length) this.selectFiles(Array.from(input.files));
    input.value = '';
  }

  drag(event: DragEvent): void {
    if (!event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    this.dragging.set(!this.uploading());
  }

  drop(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
    if (!this.uploading() && event.dataTransfer?.files.length) {
      this.selectFiles(Array.from(event.dataTransfer.files));
    }
  }

  kind(filename: string) {
    const extension = this.extension(filename).toLowerCase();
    return categories.find(category => category.extensions.some(item => item === extension)) ?? otherFile;
  }

  extension(filename: string): string {
    const dot = filename.lastIndexOf('.');
    return dot > 0 ? filename.slice(dot + 1, dot + 9).toUpperCase() : '';
  }

  formatSize(bytes: number): string {
    if (bytes >= 1024 * 1024) return `${bySize.format(bytes / (1024 * 1024))} Mo`;
    if (bytes >= 1024) return `${bySize.format(bytes / 1024)} Ko`;
    return `${bySize.format(bytes)} octets`;
  }

  private selectFiles(files: File[]): void {
    const accepted = files.filter(file => file.size > 0 && file.size <= maxFileSize);
    this.selected.set(accepted);
    this.notice.set('');
    this.error.set(accepted.length === files.length ? '' : 'Les fichiers vides ou de plus de 10 Mo ont été ignorés.');
  }

  cancel(): void {
    this.cancelUpload.next();
  }

  private errorMessage(error: unknown, fallback: string): string {
    if (!(error instanceof HttpErrorResponse)) return fallback;
    return error.status === 0 ? 'Le service de fichiers ne répond pas.' : uploadErrors[error.status] ?? fallback;
  }

  async upload(): Promise<void> {
    const files = this.selected();
    if (!files.length || this.uploading() || this.loadingFiles()) return;

    this.uploading.set(true);
    this.error.set('');
    this.notice.set('');
    const failed: File[] = [];
    const errors: string[] = [];
    let confirmed = 0;
    let canceled = false;

    try {
      for (const [index, file] of files.entries()) {
        const updateProgress = (percent: number) => this.progress.set({
          current: index + 1, total: files.length, filename: file.name, percent,
          overall: Math.floor((index * 100 + percent) / files.length)
        });
        updateProgress(0);
        try {
          const response = await firstValueFrom(this.api.upload(file).pipe(
            takeUntilDestroyed(this.lifetime),
            takeUntil(this.cancelUpload),
            tap(event => {
              if (event.type === HttpEventType.UploadProgress && event.total) {
                updateProgress(Math.min(100, Math.floor(event.loaded * 100 / event.total)));
              }
            }),
            filter((event): event is HttpResponse<StoredFile> => event.type === HttpEventType.Response)
          ), { defaultValue: null });
          if (!response) {
            if (this.lifetime.destroyed) return;
            canceled = true;
            failed.push(...files.slice(index + 1));
            break;
          }
          if (response.status === 201) {
            confirmed++;
            continue;
          }
          errors.push(`${file.name} — Le dépôt a échoué.`);
        } catch (error) {
          errors.push(`${file.name} — ${this.errorMessage(error, 'Le dépôt a échoué.')}`);
        }
        failed.push(file);
      }

      this.selected.set(failed);
      this.error.set(errors.join('\n'));
      if (canceled) {
        this.notice.set(`Envoi interrompu. ${confirmed} fichier(s) confirmé(s). Vérifiez la liste avant de renvoyer le fichier interrompu.`);
      } else if (confirmed) {
        this.notice.set(confirmed === 1 ? '1 fichier déposé.' : `${confirmed} fichiers déposés.`);
      }
      this.progress.set(null);
      if (confirmed || canceled) {
        await this.loadFiles();
      }
    } finally {
      this.uploading.set(false);
      this.progress.set(null);
    }
  }
}
