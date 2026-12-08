import { Component, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { Icon } from '../../../shared/icon';
import { Workspace, WorkspaceRole } from '../models/workspace.model';
import { WorkspaceStore } from '../services/workspace.store';
import { WorkspaceUi } from '../services/workspace-ui';
import { WorkspaceDialog } from './workspace-dialog';
@Component({
  selector: 'wm-invite-dialog', imports: [ReactiveFormsModule, Icon, WorkspaceDialog],
  template: `<wm-dialog title="Inviter un membre" [description]="'Rejoindre ' + workspace().name" [busy]="busy()" (closed)="ui.invite.set(null)"><form [formGroup]="form" (ngSubmit)="submit()" novalidate><div class="wm-dialog-body"><div class="wm-field"><label for="wm-invite-email">Adresse email</label><input id="wm-invite-email" required type="email" formControlName="email" placeholder="nom@entreprise.com" autocomplete="email" maxlength="254" [attr.aria-invalid]="form.controls.email.invalid && form.controls.email.touched" />@if (form.controls.email.invalid && form.controls.email.touched) { <p class="wm-field-error">Indiquez une adresse email valide.</p> }</div><div class="wm-field"><label for="wm-invite-role">Rôle dans l’espace</label><select id="wm-invite-role" formControlName="role"><option value="MEMBER">Membre</option><option value="VIEWER">Lecteur</option>@if (workspace().role === 'OWNER') { <option value="ADMIN">Administrateur</option> }</select><p>{{ roleDescription[form.controls.role.value] }}</p></div><div class="wm-info-note"><app-icon name="mail" [size]="18" /><p>L’invitation sera visible à la prochaine connexion avec cette adresse. Vous pourrez aussi partager son lien. Elle reste valable 7 jours.</p></div>@if (error()) { <div class="wm-alert wm-alert-error" role="alert">{{ error() }}</div> }</div><div class="wm-dialog-footer"><button type="button" class="wm-button" [disabled]="busy()" (click)="ui.invite.set(null)">Annuler</button><button type="submit" class="wm-button wm-button-primary" [disabled]="busy()">@if (busy()) { <app-icon name="loader" class="spin" [size]="16" /> }Créer l’invitation</button></div></form></wm-dialog>`
})
export class InviteMemberDialog {
  readonly workspace = input.required<Workspace>(); readonly ui = inject(WorkspaceUi); readonly store = inject(WorkspaceStore); private readonly fb = inject(FormBuilder);
  readonly busy = signal(false); readonly error = signal('');
  readonly roleDescription: Record<WorkspaceRole, string> = { OWNER: '', ADMIN: 'Gère les informations, les membres et leurs invitations.', MEMBER: 'Accède à l’espace et collabore avec l’équipe.', VIEWER: 'Consulte les informations de l’espace et ses membres.' };
  readonly form = this.fb.nonNullable.group({ email: ['', [Validators.required, Validators.email, Validators.maxLength(254)]], role: this.fb.nonNullable.control<WorkspaceRole>('MEMBER') });
  async submit(): Promise<void> {
    if (this.busy()) return;
    this.form.markAllAsTouched(); if (this.form.invalid) return;
    const actor = this.store.auth.user()?.id;
    const workspaceId = this.workspace().id;
    this.busy.set(true); this.error.set('');
    try {
      await firstValueFrom(this.store.api.invite(workspaceId, this.form.controls.email.value.trim(), this.form.controls.role.value));
      if (actor !== this.store.auth.user()?.id) return;
      let notice = 'Invitation créée. Elle est disponible dans les invitations en attente.';
      try { await this.store.refreshCurrent(workspaceId); }
      catch { notice = 'Invitation créée. Actualisez l’espace pour retrouver ses dernières informations.'; }
      if (actor !== this.store.auth.user()?.id) return;
      this.store.notice.set(notice); this.ui.invite.set(null);
    } catch (error) { this.error.set(this.store.message(error)); }
    finally { this.busy.set(false); }
  }
}
