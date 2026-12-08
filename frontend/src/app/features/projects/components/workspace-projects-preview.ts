import { Component, effect, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icon } from '../../../shared/icon';
import { AuthService } from '../../../core/auth/auth.service';
import { Project } from '../models/project.model';
import { ProjectService } from '../services/project.service';
@Component({ selector: 'pm-workspace-projects', imports: [RouterLink, Icon], templateUrl: './workspace-projects-preview.html', styleUrl: './workspace-projects-preview.css' })
export class WorkspaceProjectsPreview {
 readonly workspaceId = input.required<string>(); readonly projects = signal<Project[]>([]); readonly loading = signal(true); readonly error = signal('');
 private readonly api = inject(ProjectService); private readonly auth = inject(AuthService); private readonly retry = signal(0);
 constructor() { effect(onCleanup => { const id = this.workspaceId(); const actor = this.auth.user()?.id; this.retry(); this.loading.set(true); this.error.set(''); this.projects.set([]);
  const request = this.api.list(id, { size: 3 }).subscribe({ next: page => { if (actor === this.auth.user()?.id) { this.projects.set(page.content); this.loading.set(false); } }, error: error => { if (actor === this.auth.user()?.id) { this.error.set(error instanceof Error ? error.message : 'Projets indisponibles.'); this.loading.set(false); } } }); onCleanup(() => request.unsubscribe());
 }); }
 reload(): void { this.retry.update(value => value + 1); }
}
