import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { debounceTime, Subject, Subscription } from 'rxjs';
import { Icon } from '../../../../shared/icon';
import { WorkspaceStore } from '../../../workspaces/services/workspace.store';
import { canManage } from '../../../workspaces/models/workspace.model';
import { Project, ProjectStatus, ProjectTeamPreview } from '../../models/project.model';
import { ProjectService } from '../../services/project.service';
import { projectContext } from '../../services/project-route';
import { ProjectEditor } from '../../components/project-editor';
import { ProjectCard } from '../../components/project-card';
import { ProjectFilters } from '../../components/project-filters';
import { ProjectEmpty } from '../../components/project-empty';
import { ProjectArchiveDialog } from '../../components/project-archive-dialog';
@Component({ selector: 'pm-projects-list', imports: [Icon, ProjectEditor, ProjectCard, ProjectFilters, ProjectEmpty, ProjectArchiveDialog], templateUrl: './projects-list.html' })
export class ProjectsList {
 readonly workspace = inject(WorkspaceStore); private readonly api = inject(ProjectService); private readonly route = inject(ActivatedRoute); private readonly destroyRef = inject(DestroyRef);
 readonly teams = signal<Record<string, ProjectTeamPreview>>({});
 readonly workspaceId = signal(''); readonly projects = signal<Project[]>([]); readonly search = signal(''); readonly status = signal<ProjectStatus>('ACTIVE'); readonly sort = signal('updatedAt,desc');
 readonly page = signal(0); readonly total = signal(0); readonly pages = signal(0); readonly loading = signal(true); readonly error = signal(''); readonly notice = signal('');
 readonly editor = signal<Project | null | undefined>(undefined); readonly archiving = signal<Project | null>(null); private readonly permission = signal(false);
 readonly canCreate = computed(() => this.permission() && this.workspace.current()?.id === this.workspaceId() && canManage(this.workspace.current()));
 private request?: Subscription; private sequence = 0; private readonly searches = new Subject<{workspaceId: string; value: string}>();
 constructor() {
  projectContext(this.route).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(context => { this.workspaceId.set(context.workspaceId); this.search.set(''); this.status.set('ACTIVE'); this.sort.set('updatedAt,desc'); this.page.set(0); this.notice.set(''); this.editor.set(undefined); this.archiving.set(null); this.load(); });
  this.searches.pipe(debounceTime(250), takeUntilDestroyed(this.destroyRef)).subscribe(query => { if (query.workspaceId === this.workspaceId()) this.load(); });
  this.destroyRef.onDestroy(() => this.request?.unsubscribe());
 }
 load(): void {
  this.request?.unsubscribe(); const sequence = ++this.sequence; const workspaceId = this.workspaceId(); const actor = this.workspace.auth.user()?.id;
  this.loading.set(true); this.error.set(''); this.projects.set([]); this.teams.set({}); this.permission.set(false);
  this.request = this.api.list(workspaceId, { search: this.search().trim(), status: this.status(), page: this.page(), size: 12, sort: this.sort() }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
   next: data => { if (sequence !== this.sequence || actor !== this.workspace.auth.user()?.id || workspaceId !== this.workspaceId()) return;
    if (data.totalPages > 0 && this.page() >= data.totalPages) { this.page.set(data.totalPages - 1); this.load(); return; }
    this.projects.set(data.content); this.teams.set(data.teams ?? {}); this.total.set(data.totalElements); this.pages.set(data.totalPages); this.permission.set(data.canManage); this.loading.set(false);
   }, error: error => { if (sequence === this.sequence && actor === this.workspace.auth.user()?.id) { this.error.set(error instanceof Error ? error.message : 'Chargement impossible.'); this.loading.set(false); this.total.set(0); this.pages.set(0); } }
  });
 }
 searchChanged(value: string): void { this.search.set(value); this.page.set(0); this.searches.next({ workspaceId: this.workspaceId(), value }); }
 statusChanged(value: ProjectStatus): void { this.status.set(value); this.page.set(0); this.load(); }
 sortChanged(value: string): void { this.sort.set(value); this.page.set(0); this.load(); }
 turn(page: number): void { if (page < 0 || page >= this.pages() || this.loading()) return; this.page.set(page); this.load(); }
 saved(project: Project): void {
  if (project.workspaceId !== this.workspaceId()) return;
  const created = this.editor() === null;
  this.editor.set(undefined);
  if (created) { this.status.set('ACTIVE'); this.search.set(''); this.page.set(0); this.sort.set('updatedAt,desc'); }
  this.notice.set(created ? 'Le projet a été créé dans cet espace.' : 'Le projet a été enregistré.'); this.load();
 }
 archived(project: Project): void { if (project.workspaceId !== this.workspaceId()) return; this.archiving.set(null); this.notice.set(project.status === 'ARCHIVED' ? 'Le projet a été archivé.' : 'Le projet a été restauré.'); this.load(); }
}
