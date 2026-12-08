import { Component, computed, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink, RouterOutlet } from '@angular/router';
import { WorkspaceNavigation } from '../../workspaces/services/workspace-navigation';
import { Icon } from '../../../shared/icon';
import { ProjectEditor } from '../components/project-editor';
import { ProjectArchiveDialog } from '../components/project-archive-dialog';
import { ProjectContextStore } from '../services/project-context.store';
import { projectContext } from '../services/project-route';
@Component({ selector: 'pm-project-layout', imports: [RouterLink, RouterOutlet, Icon, ProjectEditor, ProjectArchiveDialog], providers: [ProjectContextStore], templateUrl: './project-layout.component.html', styleUrl: './project-layout.component.css' })
export class ProjectLayoutComponent {
 readonly context = inject(ProjectContextStore);
 private readonly headerNavigation = inject(WorkspaceNavigation);
 private readonly breadcrumb = computed(() => { const project = this.context.project(); return project ? {workspaceId: project.workspaceId, projectId: project.id, name: project.name, canManage: this.context.canManage()} : null; });
 private readonly route = inject(ActivatedRoute); private readonly destroyRef = inject(DestroyRef);
 constructor() {
  projectContext(this.route).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(route => this.context.open(route.workspaceId, route.projectId));
  this.destroyRef.onDestroy(this.headerNavigation.connect(this.breadcrumb));
 }
}
