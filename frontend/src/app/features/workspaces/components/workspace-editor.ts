import { Component, DestroyRef, inject, input, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { Icon } from '../../../shared/icon';
import { Workspace, WorkspaceColor, WorkspaceIcon, WORKSPACE_COLORS, WORKSPACE_ICONS } from '../models/workspace.model';
import { WorkspaceStore } from '../services/workspace.store';
import { WorkspaceUi } from '../services/workspace-ui';
import { WorkspaceDialog } from './workspace-dialog';
import { WorkspaceIdentity } from './workspace-identity';
@Component({
  selector: 'wm-workspace-editor', imports: [ReactiveFormsModule, Icon, WorkspaceDialog, WorkspaceIdentity],
  template: `<wm-dialog [title]="workspace() ? 'Modifier l’espace' : 'Créer un espace de travail'" description="Un espace commun pour les bonnes personnes et les bonnes idées." [busy]="busy()" (closed)="ui.editor.set(undefined)">
    <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
      <div class="wm-dialog-body"><div class="wm-identity-preview"><wm-identity [name]="previewName()" [color]="previewColor()" [icon]="previewIcon()" [large]="true" /><div><strong>{{ previewName() || 'Votre espace' }}</strong><p>{{ workspace() ? 'Une identité qui vous ressemble' : 'Vous en serez le propriétaire' }}</p></div></div>
      <div class="wm-field"><label for="wm-name">Nom de l’espace <span aria-hidden="true">*</span></label><input id="wm-name" required formControlName="name" placeholder="Ex. Équipe PFA 2027" maxlength="120" autocomplete="organization" [attr.aria-invalid]="invalid('name')" aria-describedby="wm-name-hint" /><p id="wm-name-hint" [class.wm-field-error]="invalid('name')">{{ invalid('name') ? 'Donnez un nom à votre espace (120 caractères maximum).' : 'Choisissez un nom facile à reconnaître.' }}</p></div>
      <div class="wm-field"><label for="wm-description">Description <span class="wm-muted">Facultatif</span></label><textarea id="wm-description" formControlName="description" placeholder="Décrivez brièvement votre espace de travail" maxlength="1000" rows="3"></textarea><span class="wm-counter">{{ form.controls.description.value.length }}/1000</span></div>
      <fieldset class="wm-field"><legend>Couleur de l’espace</legend><div class="wm-color-options">@for (color of colors; track color) { <button type="button" class="wm-color-swatch" [attr.data-color]="color" [class.selected]="previewColor() === color" [attr.aria-pressed]="previewColor() === color" [attr.aria-label]="colorLabel[color]" (click)="chooseColor(color)">@if (previewColor() === color) { <app-icon name="check" [size]="16" /> }</button> }</div></fieldset>
      <fieldset class="wm-field"><legend>Symbole de l’espace</legend><div class="wm-symbol-options">@for (symbol of icons; track symbol.value) { <button type="button" class="wm-symbol-option" [class.selected]="previewIcon() === symbol.value" [attr.aria-pressed]="previewIcon() === symbol.value" (click)="chooseIcon(symbol.value)"><wm-identity [name]="previewName() || 'Votre espace'" [color]="previewColor()" [icon]="symbol.value" /><span>{{ symbol.label }}</span></button> }</div></fieldset>
      @if (error()) { <div class="wm-alert wm-alert-error" role="alert"><app-icon name="alert" [size]="18" />{{ error() }}</div> }</div>
      <div class="wm-dialog-footer"><button type="button" class="wm-button" [disabled]="busy()" (click)="ui.editor.set(undefined)">Annuler</button><button class="wm-button wm-button-primary" type="submit" [disabled]="busy()">@if (busy()) { <app-icon name="loader" [size]="16" class="spin" /> }{{ busy() ? 'Enregistrement…' : workspace() ? 'Enregistrer' : 'Créer l’espace' }}</button></div>
    </form></wm-dialog>`
})
export class WorkspaceEditor implements OnInit {
  readonly workspace = input<Workspace | null>(null); readonly ui = inject(WorkspaceUi); readonly store = inject(WorkspaceStore); private readonly router = inject(Router); private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  readonly colors = WORKSPACE_COLORS; readonly icons = WORKSPACE_ICONS; readonly colorLabel: Record<WorkspaceColor, string> = { forest: 'Vert forêt', sage: 'Sauge', mint: 'Menthe', olive: 'Olive', emerald: 'Émeraude', sand: 'Sable', cream: 'Crème', orange: 'Orange', terracotta: 'Terre cuite', stone: 'Pierre', slate: 'Pierre', blue: 'Vert forêt', amber: 'Ocre', clay: 'Argile' };
  readonly busy = signal(false); readonly error = signal(''); readonly previewName = signal(''); readonly previewColor = signal<WorkspaceColor>('forest'); readonly previewIcon = signal<WorkspaceIcon>('initials');
  readonly form = this.fb.nonNullable.group({ name: ['', [Validators.required, Validators.maxLength(120), Validators.pattern(/\S/)]], description: ['', Validators.maxLength(1000)], color: this.fb.nonNullable.control<WorkspaceColor>('forest'), icon: this.fb.nonNullable.control<WorkspaceIcon>('initials') });
  ngOnInit(): void { const workspace = this.workspace(); if (workspace) { this.form.patchValue(workspace); this.previewName.set(workspace.name); this.previewColor.set(workspace.color); this.previewIcon.set(workspace.icon); } this.form.controls.name.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(value => this.previewName.set(value)); }
  chooseColor(color: WorkspaceColor): void { this.form.controls.color.setValue(color); this.previewColor.set(color); }
  chooseIcon(icon: WorkspaceIcon): void { this.form.controls.icon.setValue(icon); this.previewIcon.set(icon); }
  invalid(key: 'name' | 'description'): boolean { const control = this.form.controls[key]; return control.invalid && control.touched; }
  async submit(): Promise<void> { if (this.busy()) return; this.form.markAllAsTouched(); if (this.form.invalid) return; this.busy.set(true); this.error.set(''); try { const existing = this.workspace(); const saved = await this.store.save({ ...this.form.getRawValue(), version: existing?.version }, existing ?? undefined); this.ui.editor.set(undefined); if (!existing) await this.router.navigate(['/workspaces', saved.id]); } catch (error) { this.error.set(this.store.message(error)); } finally { this.busy.set(false); } }
}
