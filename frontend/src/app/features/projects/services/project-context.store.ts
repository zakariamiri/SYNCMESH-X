import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { Subscription } from 'rxjs';
import { WorkspaceStore } from '../../workspaces/services/workspace.store';
import { canManage } from '../../workspaces/models/workspace.model';
import { Project, ProjectScope } from '../models/project.model';
import { ProjectService } from './project.service';
@Injectable()
export class ProjectContextStore {
 readonly workspace = inject(WorkspaceStore);
 private readonly api = inject(ProjectService); private readonly destroyRef = inject(DestroyRef);
 readonly workspaceId = signal(''); readonly projectId = signal('');
 private readonly record = signal<Project | null>(null); private readonly actorId = signal<string | undefined>(undefined);
 readonly project = computed(() => this.actorId() === this.workspace.auth.user()?.id ? this.record() : null);
 readonly scope = computed<ProjectScope | null>(() => { const project = this.project(); return project ? { workspaceId: project.workspaceId, projectId: project.id } : null; });
 readonly canManage = computed(() => !!this.project()?.canManage && this.workspace.current()?.id === this.workspaceId() && canManage(this.workspace.current()));
 readonly loading = signal(true); readonly error = signal(''); readonly notice = signal(''); readonly editing = signal(false); readonly archiving = signal(false);
 private request?: Subscription; private sequence = 0;
 constructor() { this.destroyRef.onDestroy(() => this.request?.unsubscribe()); }
 open(workspaceId: string, projectId: string): void {
  this.workspaceId.set(workspaceId); this.projectId.set(projectId); this.notice.set(''); this.editing.set(false); this.archiving.set(false); this.reload();
 }
 reload(): void {
  this.request?.unsubscribe(); const sequence = ++this.sequence; const actor = this.workspace.auth.user()?.id;
  const workspaceId = this.workspaceId(); const projectId = this.projectId();
  this.actorId.set(actor); this.record.set(null); this.loading.set(true); this.error.set(''); this.editing.set(false); this.archiving.set(false);
  if (!actor) { this.loading.set(false); this.error.set('Votre session a expiré. Reconnectez-vous.'); return; }
  this.request = this.api.get(workspaceId, projectId).subscribe({
   next: project => {
    if (sequence !== this.sequence || actor !== this.workspace.auth.user()?.id) return;
    if (project.workspaceId !== workspaceId || project.id !== projectId) { this.error.set('Ce projet ne correspond pas à l’espace sélectionné.'); this.loading.set(false); return; }
    this.record.set(project); this.loading.set(false);
   },
   error: error => { if (sequence === this.sequence && actor === this.workspace.auth.user()?.id) { this.error.set(error instanceof Error ? error.message : 'Projet indisponible.'); this.loading.set(false); } }
  });
 }
 updateProject(project: Project): boolean {
  if (this.actorId() !== this.workspace.auth.user()?.id || project.workspaceId !== this.workspaceId() || project.id !== this.projectId()) return false;
  this.record.set(project); return true;
 }
 saved(project: Project): void {
  if (this.actorId() !== this.workspace.auth.user()?.id || project.workspaceId !== this.workspaceId() || project.id !== this.projectId()) return;
  const archiving = this.archiving(); this.editing.set(false); this.archiving.set(false); this.record.set(project);
  this.notice.set(archiving ? project.status === 'ARCHIVED' ? 'Le projet a été archivé.' : 'Le projet a été restauré.' : 'Les informations du projet ont été mises à jour.');
 }
}
