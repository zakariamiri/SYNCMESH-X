import { effect, inject, Injectable, signal } from '@angular/core';
import { AuthService } from '../../../core/auth/auth.service';
import { Workspace } from '../models/workspace.model';
export interface WorkspaceConfirmation { title: string; description: string; label: string; name?: string; danger?: boolean; action: () => Promise<unknown>; }
@Injectable({ providedIn: 'root' })
export class WorkspaceUi {
  readonly editor = signal<Workspace | null | undefined>(undefined); readonly invite = signal<Workspace | null>(null);
  readonly confirmation = signal<WorkspaceConfirmation | null>(null);
  private readonly auth = inject(AuthService);
  private userId = this.auth.user()?.id;
  constructor() { effect(() => { const id = this.auth.user()?.id; if (id !== this.userId) { this.userId = id; this.editor.set(undefined); this.invite.set(null); this.confirmation.set(null); } }); }
}
