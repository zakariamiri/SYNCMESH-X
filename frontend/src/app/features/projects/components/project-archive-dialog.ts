import { Component, DestroyRef, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';
import { Icon } from '../../../shared/icon';
import { WorkspaceDialog } from '../../workspaces/components/workspace-dialog';
import { Project } from '../models/project.model';
import { ProjectService } from '../services/project.service';
@Component({ selector: 'pm-archive-dialog', imports: [Icon, WorkspaceDialog], templateUrl: './project-archive-dialog.html' })
export class ProjectArchiveDialog {
 readonly project = input.required<Project>(); readonly saved = output<Project>(); readonly closed = output<void>(); readonly busy = signal(false); readonly error = signal('');
 private readonly api = inject(ProjectService); private readonly destroyRef = inject(DestroyRef);
 confirm(): void { if (this.busy()) return; this.busy.set(true); this.error.set(''); this.api.archive(this.project(), this.project().status === 'ACTIVE').pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.busy.set(false))).subscribe({ next: project => this.saved.emit(project), error: error => this.error.set(error instanceof Error ? error.message : 'Action impossible.') }); }
}
