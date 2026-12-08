import { Component, DestroyRef, inject, input, OnInit, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { finalize } from 'rxjs';
import { Icon } from '../../../shared/icon';
import { WorkspaceDialog } from '../../workspaces/components/workspace-dialog';
import { Project } from '../models/project.model';
import { ProjectApiError, ProjectService } from '../services/project.service';
@Component({ selector: 'pm-project-editor', imports: [ReactiveFormsModule, Icon, WorkspaceDialog], templateUrl: './project-editor.html' })
export class ProjectEditor implements OnInit {
  readonly workspaceId = input.required<string>(); readonly workspaceName = input.required<string>(); readonly project = input<Project | null>(null);
  readonly saved = output<Project>(); readonly closed = output<void>(); readonly busy = signal(false); readonly error = signal(''); readonly conflict = signal(false);
  private readonly api = inject(ProjectService); private readonly destroyRef = inject(DestroyRef); private readonly fb = inject(FormBuilder);
  readonly form = this.fb.nonNullable.group({ name: ['', [Validators.required, Validators.maxLength(120), Validators.pattern(/\S/)]], description: ['', Validators.maxLength(1000)], progress: this.fb.control<number | null>(null, [Validators.min(0), Validators.max(100), Validators.pattern(/^\d+$/)]) });
  ngOnInit(): void { const project = this.project(); if (project) this.form.patchValue(project); }
  invalid(): boolean { return this.form.controls.name.touched && this.form.controls.name.invalid; }
  submit(): void {
    if (this.busy() || this.conflict()) return; this.form.markAllAsTouched(); if (this.form.invalid) return;
    this.busy.set(true); this.error.set(''); const current = this.project();
    const input = { name: this.form.controls.name.value.trim(), description: this.form.controls.description.value.trim(), progress: this.form.controls.progress.value, ...(current && this.form.controls.progress.value === null ? { clearProgress: true } : {}) };
    (current ? this.api.update(current, input) : this.api.create(this.workspaceId(), input)).pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.busy.set(false))).subscribe({
      next: project => this.saved.emit(project), error: error => { this.error.set(error instanceof Error ? error.message : 'Enregistrement impossible.'); this.conflict.set(error instanceof ProjectApiError && error.status === 409); }
    });
  }
}
