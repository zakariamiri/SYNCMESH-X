import { effect, inject, Injectable, signal } from '@angular/core';
import { firstValueFrom, forkJoin } from 'rxjs';
import { Router } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { WorkspaceApi } from '../../../core/workspace/workspace-api';
import { Workspace, WorkspaceInput, WorkspaceInvitation } from '../models/workspace.model';
import { WorkspaceService } from './workspace.service';
import { WorkspaceRecents } from './workspace-recents';

@Injectable({ providedIn: 'root' })
export class WorkspaceStore {
  readonly api = inject(WorkspaceService);
  readonly auth = inject(AuthService);
  private readonly profiles = inject(WorkspaceApi);
  private readonly router = inject(Router);
  private readonly recents = inject(WorkspaceRecents);
  readonly workspaces = signal<Workspace[]>([]); readonly invitations = signal<WorkspaceInvitation[]>([]);
  readonly current = signal<Workspace | null>(null); readonly loading = signal(false); readonly detailLoading = signal(false);
  readonly error = signal(''); readonly detailError = signal(''); readonly notice = signal('');
  private listSequence = 0; private detailSequence = 0; private actorId = this.auth.user()?.id;
  constructor() {
    effect(() => { const id = this.auth.user()?.id; if (id !== this.actorId) {
      this.actorId = id; this.listSequence++; this.detailSequence++; this.workspaces.set([]); this.invitations.set([]);
      this.current.set(null); this.notice.set(''); this.loading.set(false); this.detailLoading.set(false);
      this.error.set(''); this.detailError.set('');
      if (!id) void this.router.navigateByUrl('/auth/login');
      else { void this.router.navigateByUrl('/workspaces'); void this.loadList(); }
    } });
  }
  async loadList(): Promise<void> {
    const sequence = ++this.listSequence; const actor = this.auth.user()?.id; this.loading.set(true); this.error.set('');
    try {
      await this.profiles.syncProfile();
      const data = await firstValueFrom(forkJoin({ workspaces: this.api.list(), invitations: this.api.myInvitations() }));
      if (sequence === this.listSequence && actor === this.auth.user()?.id) { this.workspaces.set(data.workspaces); this.invitations.set(data.invitations); }
    } catch (error) { if (sequence === this.listSequence) this.error.set(this.message(error)); }
    finally { if (sequence === this.listSequence) this.loading.set(false); }
  }
  async loadWorkspace(id: string): Promise<void> {
    const sequence = ++this.detailSequence; const actor = this.auth.user()?.id; this.current.set(null); this.detailLoading.set(true); this.detailError.set('');
    try { const workspace = await firstValueFrom(this.api.get(id)); if (sequence === this.detailSequence && actor === this.auth.user()?.id) { this.current.set(workspace); this.upsert(workspace); this.recents.record(workspace.id); } }
    catch (error) { if (sequence === this.detailSequence) this.detailError.set(this.message(error)); }
    finally { if (sequence === this.detailSequence) this.detailLoading.set(false); }
  }
  async save(input: WorkspaceInput, workspace?: Workspace): Promise<Workspace> {
    const actor = this.auth.user()?.id;
    const saved = await firstValueFrom(workspace ? this.api.update(workspace.id, input) : this.api.create(input));
    this.sameAccount(actor);
    this.upsert(saved); if (!workspace || this.current()?.id === saved.id) this.current.set(saved);
    this.notice.set(workspace ? 'Les modifications ont été enregistrées.' : 'Votre espace est prêt. Bienvenue chez vous.'); return saved;
  }
  async archive(workspace: Workspace): Promise<void> {
    const actor = this.auth.user()?.id;
    const saved = await firstValueFrom(this.api.archive(workspace.id, !workspace.archived)); this.sameAccount(actor); this.upsert(saved);
    if (this.current()?.id === saved.id) this.current.set(saved);
    this.notice.set(saved.archived ? 'L’espace a été archivé. Vous pouvez le restaurer à tout moment.' : 'L’espace a été restauré.');
  }
  async remove(workspace: Workspace, leave = false): Promise<void> {
    const actor = this.auth.user()?.id;
    await firstValueFrom(leave ? this.api.leave(workspace.id) : this.api.delete(workspace.id, workspace.name));
    this.sameAccount(actor);
    this.workspaces.update(list => list.filter(item => item.id !== workspace.id)); this.current.set(null);
    this.notice.set(leave ? 'Vous avez quitté cet espace.' : 'L’espace a été supprimé.');
  }
  upsert(workspace: Workspace): void { this.workspaces.update(list => [workspace, ...list.filter(item => item.id !== workspace.id)].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))); }
  async refreshCurrent(id: string): Promise<void> { const actor = this.auth.user()?.id; const saved = await firstValueFrom(this.api.get(id)); if (actor === this.auth.user()?.id && this.current()?.id === id) { this.current.set(saved); this.upsert(saved); } }
  private sameAccount(actor: string | undefined): void { if (!actor || actor !== this.auth.user()?.id) throw new Error('Votre session a changé. Revenez à vos espaces.'); }
  message(error: unknown): string { return error instanceof Error ? error.message : 'L’action n’a pas abouti. Réessayez.'; }
}
