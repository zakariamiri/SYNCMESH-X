import { Component, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Icon } from '../../../shared/icon';
import { WorkspaceUi, WorkspaceConfirmation } from '../services/workspace-ui';
import { WorkspaceStore } from '../services/workspace.store';
import { WorkspaceDialog } from './workspace-dialog';
import { WorkspaceEditor } from './workspace-editor';
import { InviteMemberDialog } from './invite-member-dialog';
@Component({
  selector: 'wm-confirm-dialog', imports: [WorkspaceDialog, FormsModule, Icon],
  template: `<wm-dialog [title]="confirmation().title" [description]="confirmation().description" [busy]="busy()" (closed)="ui.confirmation.set(null)"><div class="wm-dialog-body">@if (confirmation().name; as name) { <div class="wm-field"><label for="wm-confirm-name">Pour confirmer, saisissez <strong>{{ name }}</strong></label><input id="wm-confirm-name" [(ngModel)]="confirmationName" autocomplete="off" /></div> }@if (error()) { <div class="wm-alert wm-alert-error" role="alert">{{ error() }}</div> }</div><div class="wm-dialog-footer"><button class="wm-button" [disabled]="busy()" (click)="ui.confirmation.set(null)">Annuler</button><button class="wm-button" [class.wm-button-danger]="confirmation().danger" [class.wm-button-primary]="!confirmation().danger" [disabled]="busy() || (!!confirmation().name && confirmationName !== confirmation().name)" (click)="confirm()">@if (busy()) { <app-icon name="loader" class="spin" [size]="16" /> }{{ confirmation().label }}</button></div></wm-dialog>`
})
export class WorkspaceConfirmDialog {
  readonly confirmation = input.required<WorkspaceConfirmation>(); readonly ui = inject(WorkspaceUi); readonly store = inject(WorkspaceStore);
  readonly busy = signal(false); readonly error = signal(''); confirmationName = '';
  async confirm(): Promise<void> { if (this.busy() || (this.confirmation().name && this.confirmationName !== this.confirmation().name)) return; this.busy.set(true); this.error.set(''); try { await this.confirmation().action(); this.ui.confirmation.set(null); } catch (error) { this.error.set(this.store.message(error)); } finally { this.busy.set(false); } }
}
@Component({
  selector: 'wm-dialogs', imports: [WorkspaceEditor, InviteMemberDialog, WorkspaceConfirmDialog],
  template: `@if (ui.editor() !== undefined) { <wm-workspace-editor [workspace]="ui.editor() ?? null" /> } @if (ui.invite(); as workspace) { <wm-invite-dialog [workspace]="workspace" /> } @if (ui.confirmation(); as confirmation) { <wm-confirm-dialog [confirmation]="confirmation" /> }`
})
export class WorkspaceDialogs { readonly ui = inject(WorkspaceUi); }
