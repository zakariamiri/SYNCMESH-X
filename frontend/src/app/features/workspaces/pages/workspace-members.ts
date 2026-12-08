import { ProfileAvatar } from '../../../shared/profile-avatar';
import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, OnInit, signal } from '@angular/core';
import { firstValueFrom, forkJoin, of } from 'rxjs';
import { Icon } from '../../../shared/icon';
import { canManage, initials, ROLE_LABELS, WorkspaceInvitation, WorkspaceMember, WorkspaceRole } from '../models/workspace.model';
import { WorkspaceStore } from '../services/workspace.store';
import { WorkspaceUi } from '../services/workspace-ui';
@Component({
  selector: 'app-workspace-members', imports: [DatePipe, Icon, ProfileAvatar], templateUrl: './workspace-members.html', styleUrl: './workspace-members.css'
})
export class WorkspaceMembers implements OnInit {
  readonly store = inject(WorkspaceStore); readonly ui = inject(WorkspaceUi); readonly roles = ROLE_LABELS; readonly initials = initials; readonly canManage = canManage;
  readonly members = signal<WorkspaceMember[]>([]); readonly invitations = signal<WorkspaceInvitation[]>([]); readonly loading = signal(true); readonly busy = signal(false); readonly error = signal(''); readonly search = signal(''); readonly tab = signal<'members' | 'invitations'>('members');
  readonly visibleMembers = computed(() => this.members().filter(member => `${member.displayName} ${member.email || ''}`.toLocaleLowerCase().includes(this.search().trim().toLocaleLowerCase())));
  private invitationWasOpen = false;
  constructor() { effect(() => { const open = !!this.ui.invite(); if (this.invitationWasOpen && !open) void this.load(); this.invitationWasOpen = open; }); }
  ngOnInit(): void { void this.load(); }
  async load(): Promise<void> { const workspace = this.store.current(); if (!workspace) return; this.loading.set(true); this.error.set(''); try { const data = await firstValueFrom(forkJoin({ members: this.store.api.members(workspace.id), invitations: canManage(workspace) ? this.store.api.invitations(workspace.id) : of([] as WorkspaceInvitation[]) })); this.members.set(data.members); this.invitations.set(data.invitations); } catch (error) { this.error.set(this.store.message(error)); } finally { this.loading.set(false); } }
  canEdit(member: WorkspaceMember): boolean { const workspace = this.store.current(); return canManage(workspace) && member.userId !== this.store.auth.user()?.id && member.role !== 'OWNER' && (workspace?.role === 'OWNER' || member.role !== 'ADMIN'); }
  async changeRole(member: WorkspaceMember, event: Event): Promise<void> { const select = event.target as HTMLSelectElement; const role = select.value as WorkspaceRole; select.value = member.role; const workspace = this.store.current(); if (!workspace || this.busy() || !this.canEdit(member) || member.role === role) return; this.busy.set(true); this.error.set(''); try { await firstValueFrom(this.store.api.role(workspace.id, member.userId, role)); await this.refreshWorkspace(); await this.load(); this.store.notice.set('Le rôle a été mis à jour.'); } catch (error) { this.error.set(this.store.message(error)); } finally { this.busy.set(false); } }
  remove(member: WorkspaceMember): void { const workspace = this.store.current(); if (!workspace || !this.canEdit(member)) return; this.ui.confirmation.set({ title: 'Retirer ce membre ?', description: `${member.displayName} perdra l’accès à « ${workspace.name} ».`, label: 'Retirer le membre', danger: true, action: async () => { await firstValueFrom(this.store.api.remove(workspace.id, member.userId)); await this.refreshWorkspace(); await this.load(); this.store.notice.set('Le membre a été retiré de l’espace.'); } }); }
  canCancel(invitation: WorkspaceInvitation): boolean { return canManage(this.store.current()) && (this.store.current()?.role === 'OWNER' || invitation.role !== 'ADMIN'); }
  cancel(invitation: WorkspaceInvitation): void { const workspace = this.store.current(); if (!workspace || !this.canCancel(invitation)) return; this.ui.confirmation.set({ title: 'Annuler cette invitation ?', description: `L’invitation de ${invitation.email} ne permettra plus de rejoindre cet espace.`, label: 'Annuler l’invitation', danger: true, action: async () => { await firstValueFrom(this.store.api.cancel(workspace.id, invitation.id)); await this.refreshWorkspace(); await this.load(); this.store.notice.set('L’invitation a été annulée.'); } }); }
  async copyLink(invitation: WorkspaceInvitation): Promise<void> { try { await navigator.clipboard.writeText(`${location.origin}/workspaces?invitation=${encodeURIComponent(invitation.id)}`); this.store.notice.set('Lien d’invitation copié. Seul le compte destinataire pourra l’accepter.'); } catch { this.error.set('Le lien n’a pas pu être copié. Autorisez le presse-papiers puis réessayez.'); } }
  private async refreshWorkspace(): Promise<void> { const id = this.store.current()?.id; if (id) await this.store.refreshCurrent(id); }
}
