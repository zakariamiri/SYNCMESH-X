import { ProfileAvatar } from '../../../../shared/profile-avatar';
import { Component, computed, DestroyRef, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { Icon } from '../../../../shared/icon';
import { WorkspaceDialog } from '../../../workspaces/components/workspace-dialog';
import { ProjectPerson, ProjectTeam } from '../../models/project.model';
import { ProjectContextStore } from '../../services/project-context.store';
import { ProjectApiError, ProjectService } from '../../services/project.service';
@Component({ selector: 'pm-project-members', imports: [Icon, FormsModule, RouterLink, WorkspaceDialog, ProfileAvatar], templateUrl: './project-members.html', styleUrl: './project-members.css' })
export class ProjectMembers {
 readonly context = inject(ProjectContextStore);
 private readonly api = inject(ProjectService);
 private readonly destroyRef = inject(DestroyRef);
 private readonly record = signal<ProjectTeam | null>(null);
 private readonly loadedScope = signal('');
 private readonly scopeKey = computed(() => { const scope = this.context.scope(); const actor = this.context.workspace.auth.user()?.id; return scope && actor ? actor + '/' + scope.workspaceId + '/' + scope.projectId : ''; });
 readonly team = computed(() => this.loadedScope() === this.scopeKey() ? this.record() : null);
 readonly loading = signal(true); readonly error = signal(''); readonly notice = signal('');
 readonly search = signal(''); readonly filter = signal('all'); readonly busy = signal('');
 readonly removing = signal<ProjectPerson | null>(null);
 readonly assignedCount = computed(() => this.team()?.people.filter(person => person.assigned && !person.automaticAccess).length ?? 0);
 readonly canEdit = computed(() => this.context.canManage() && this.team()?.project.status === 'ACTIVE');
 readonly people = computed(() => {
  const term = this.search().trim().toLocaleLowerCase('fr');
  return this.team()?.people.filter(person => (!term || (person.displayName + ' ' + person.email).toLocaleLowerCase('fr').includes(term)) &&
   (this.filter() === 'all' || (this.filter() === 'assigned' ? person.assigned || person.automaticAccess : !person.assigned && !person.automaticAccess))) ?? [];
 });
 private request?: Subscription; private mutation?: Subscription; private sequence = 0;
 constructor() {
  effect(() => { const key = this.scopeKey(); untracked(() => { this.search.set(''); this.filter.set('all'); this.notice.set(''); this.removing.set(null); this.load(key); }); });
  this.destroyRef.onDestroy(() => { this.request?.unsubscribe(); this.mutation?.unsubscribe(); });
 }
 reload(): void { this.load(this.scopeKey()); }
 private load(key: string, keepError = false): void {
  this.request?.unsubscribe(); this.mutation?.unsubscribe(); this.busy.set(''); this.removing.set(null); const sequence = ++this.sequence;
  this.record.set(null); this.loadedScope.set(''); this.loading.set(true); if (!keepError) this.error.set('');
  const scope = this.context.scope(); if (!key || !scope) { this.loading.set(false); return; }
  this.request = this.api.members(scope.workspaceId, scope.projectId).subscribe({
   next: team => { if (key !== this.scopeKey() || sequence !== this.sequence) return; this.accept(team, key); this.loading.set(false); },
   error: error => { if (key === this.scopeKey() && sequence === this.sequence) { this.loading.set(false); this.error.set(error instanceof Error ? error.message : 'Impossible de charger les affectations.'); } }
  });
 }
 private accept(team: ProjectTeam, key: string): void {
  if (!this.context.updateProject(team.project)) { this.error.set('Les affectations ne correspondent pas au projet sélectionné.'); return; }
  this.record.set(team); this.loadedScope.set(key);
 }
 initials(person: ProjectPerson): string { return (person.displayName || person.email || '?').trim().split(/\s+/).slice(0, 2).map(part => part.charAt(0)).join('').toUpperCase(); }
 role(person: ProjectPerson): string { return ({ OWNER: 'Propriétaire', ADMIN: 'Administrateur', MEMBER: 'Membre', VIEWER: 'Lecteur' } as Record<string, string>)[person.workspaceRole] || 'Membre'; }
 assign(person: ProjectPerson): void { this.change(person, false); }
 confirmRemoval(): void { const person = this.removing(); if (person) this.change(person, true); }
 private change(person: ProjectPerson, remove: boolean): void {
  const team = this.team(); if (!team || !this.canEdit() || this.busy() || person.automaticAccess) return;
  const key = this.scopeKey(); const sequence = this.sequence; this.busy.set(person.userId); this.error.set(''); this.notice.set('');
  this.mutation = (remove ? this.api.removeMember(team.project, person.userId) : this.api.assignMember(team.project, person.userId)).subscribe({
   next: result => { if (key !== this.scopeKey() || sequence !== this.sequence) return; this.accept(result, key); this.busy.set(''); this.removing.set(null); this.notice.set(remove ? 'La personne a été retirée de ce projet.' : 'La personne a été affectée à ce projet.'); },
   error: error => { if (key !== this.scopeKey() || sequence !== this.sequence) return; this.busy.set(''); this.removing.set(null); this.error.set(error instanceof Error ? error.message : 'Affectation impossible.'); if (error instanceof ProjectApiError && error.status === 409) this.load(key, true); }
  });
 }
}
