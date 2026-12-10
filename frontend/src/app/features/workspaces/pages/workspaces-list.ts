import { DatePipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { Icon } from '../../../shared/icon';
import { WorkspaceDate } from '../components/workspace-date';
import { WorkspaceRecentAccess } from '../components/workspace-recent-access';
import { WorkspaceAccount } from '../components/workspace-account';
import { WorkspaceDialogs } from '../components/workspace-dialogs';
import { WorkspaceIdentity } from '../components/workspace-identity';
import { WorkspaceMenu } from '../components/workspace-menu';
import { canManage, ROLE_LABELS, Workspace, WorkspaceInvitation, WorkspaceRole } from '../models/workspace.model';
import { filterWorkspaces } from '../services/workspace-filters';
import { WorkspaceStore } from '../services/workspace.store';
import { WorkspaceUi } from '../services/workspace-ui';
@Component({
  selector: 'app-workspaces-list',
  imports: [
    WorkspaceDate, WorkspaceRecentAccess, DatePipe, RouterLink, Icon,
    WorkspaceAccount, WorkspaceDialogs, WorkspaceIdentity, WorkspaceMenu
  ],
  templateUrl: './workspaces-list.html', styleUrl: './workspaces-list.css', host: { class: 'wm wm-list-screen' }
})
export class WorkspacesList implements OnInit {
  readonly store = inject(WorkspaceStore); readonly ui = inject(WorkspaceUi); private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  readonly userName = computed(() => {
    const user = this.store.auth.user();
    const metadata = user?.user_metadata ?? {};
    const name = [metadata['full_name'], metadata['name'], metadata['display_name'], metadata['preferred_username']].find(value => typeof value === 'string' && value.trim());
    return typeof name === 'string' ? name.trim() : user?.email?.split('@')[0] || '';
  });
  readonly roles = ROLE_LABELS; readonly canManage = canManage; readonly search = signal(''); readonly filter = signal<'active' | 'archived'>('active');
  readonly view = signal<'grid' | 'list'>('grid'); readonly sort = signal('recent'); readonly busy = signal(''); readonly actionError = signal('');
  readonly activeCount = computed(() => this.store.workspaces().filter(w => !w.archived).length);
  readonly archivedCount = computed(() => this.store.workspaces().filter(w => w.archived).length);
  readonly createdFrom = signal(''); readonly createdTo = signal(''); readonly role = signal<WorkspaceRole | ''>('');
  readonly hasFilters = computed(() => !!(this.search().trim() || this.createdFrom() || this.createdTo() || this.role()));
  readonly invalidDateRange = computed(() => !!this.createdFrom() && !!this.createdTo() && this.createdFrom() > this.createdTo());
  readonly visible = computed(() => filterWorkspaces(this.store.workspaces(), { search: this.search(), archived: this.filter() === 'archived', role: this.role(), createdFrom: this.createdFrom(), createdTo: this.createdTo(), sort: this.sort() }));
  resetFilters(): void { this.search.set(''); this.createdFrom.set(''); this.createdTo.set(''); this.role.set(''); this.sort.set('recent'); }
  ngOnInit(): void {
    void this.store.loadList();
    if (this.route.snapshot.queryParamMap.get('create') === '1') {
      this.ui.editor.set(null);
      void this.router.navigate([], { relativeTo: this.route, queryParams: { create: null }, queryParamsHandling: 'merge', replaceUrl: true });
    }
  }
  closeMenu(event: Event): void { (event.currentTarget as HTMLElement).closest('details')?.removeAttribute('open'); }
  archive(workspace: Workspace): void { this.ui.confirmation.set({ title: workspace.archived ? 'Restaurer cet espace ?' : 'Archiver cet espace ?', description: workspace.archived ? 'Les membres pourront de nouveau accéder aux actions de gestion.' : 'Les informations restent consultables. Vous pourrez restaurer cet espace à tout moment.', label: workspace.archived ? 'Restaurer l’espace' : 'Archiver l’espace', action: () => this.store.archive(workspace) }); }
  remove(workspace: Workspace, leave = false): void { this.ui.confirmation.set({ title: leave ? 'Quitter cet espace ?' : 'Supprimer cet espace ?', description: leave ? 'Vous perdrez l’accès à cet espace. Une nouvelle invitation sera nécessaire pour le rejoindre.' : 'Cette action supprime définitivement l’espace, ses adhésions et ses invitations.', label: leave ? 'Quitter l’espace' : 'Supprimer définitivement', danger: true, name: leave ? undefined : workspace.name, action: () => this.store.remove(workspace, leave) }); }
  async accept(invitation: WorkspaceInvitation): Promise<void> { if (this.busy()) return; this.busy.set(invitation.id); this.actionError.set(''); const actor = this.store.auth.user()?.id; try { const workspace = await firstValueFrom(this.store.api.accept(invitation.id)); if (actor !== this.store.auth.user()?.id) return; this.store.upsert(workspace); this.store.invitations.update(items => items.filter(i => i.id !== invitation.id)); this.store.notice.set('Vous avez rejoint l’espace. Bienvenue dans l’équipe.'); await this.router.navigate(['/workspaces', workspace.id]); } catch (error) { this.actionError.set(this.store.message(error)); } finally { this.busy.set(''); } }
  decline(invitation: WorkspaceInvitation): void { this.ui.confirmation.set({ title: 'Décliner cette invitation ?', description: `Vous ne rejoindrez pas « ${invitation.workspaceName} ».`, label: 'Décliner l’invitation', action: async () => { await firstValueFrom(this.store.api.decline(invitation.id)); this.store.invitations.update(items => items.filter(i => i.id !== invitation.id)); this.store.notice.set('Invitation déclinée.'); } }); }
}
