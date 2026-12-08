import { Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService, authErrorMessage } from '../../../core/auth/auth.service';
import { Icon } from '../../../shared/icon';
import { ProfileAvatar, accountAvatar } from '../../../shared/profile-avatar';
import { initials } from '../models/workspace.model';
import { WorkspaceMenu } from './workspace-menu';
import { WorkspaceApi } from '../../../core/workspace/workspace-api';
@Component({
  selector: 'wm-account', imports: [Icon, ProfileAvatar, WorkspaceMenu],
  styles: `
    .wm-account-profile { position:relative; }
    .wm-account-profile summary { cursor:pointer;list-style:none; }
    .wm-account-profile summary::-webkit-details-marker { display:none; }
    .wm-profile-panel { position:absolute;right:0;top:calc(100% + 12px);z-index:100;width:280px;padding:16px;border:1px solid var(--wm-border);border-radius:8px;background:var(--wm-bg); }
    .wm-profile-panel strong { display:block;font-size:13px;color:var(--wm-text); }
    .wm-profile-panel small { display:block;margin-top:4px;overflow-wrap:anywhere;color:var(--wm-muted);font-size:11px; }
    .wm-profile-panel p { margin:12px 0;color:var(--wm-muted);font-size:11px;line-height:1.6; }
    .wm-profile-panel .wm-button { width:100%;margin-top:4px; }
    .wm-profile-panel .wm-photo-error { color:var(--wm-danger); }
    .wm-notification-symbol { display: inline-grid; place-items: center; width: 31px; height: 31px; color: var(--wm-muted); }
    .wm-account .wm-avatar { width: 32px; height: 32px; border: 1px solid #b9c9ad; outline: none; border-radius: 50%; background: #214d3e; color: #ffffff; font-size: 12px; font-weight: 600; line-height: 1; letter-spacing: .3px; box-shadow: none; }
  `,

  template: `<div class="wm-account"><span class="wm-notification-symbol" role="img" title="Notifications" aria-label="Notifications"><app-icon name="bell" [size]="19" /></span><details wmMenu class="wm-account-profile"><summary class="wm-avatar" [title]="'Profil de ' + name()" [attr.aria-label]="'Ouvrir le profil de ' + name()"><app-profile-avatar [name]="name()" [url]="avatarUrl()" /></summary><div class="wm-profile-panel"><strong>{{ name() }}</strong><small>{{ auth.user()?.email }}</small><p>{{ avatarUrl() ? 'Votre photo de compte est utilisée dans MeshX.' : 'Aucune photo Google n’est associée à ce compte.' }}</p><button type="button" class="wm-button" [disabled]="photoBusy()" (click)="usePhoto()"><app-icon [name]="photoBusy() ? 'loader' : 'link'" [size]="15" />{{ avatarUrl() ? 'Actualiser ma photo Google' : 'Utiliser ma photo Google' }}</button>@if (photoError()) { <p class="wm-photo-error" role="alert">{{ photoError() }}</p> }</div></details><button type="button" class="wm-icon-button" aria-label="Se déconnecter" title="Se déconnecter" [disabled]="busy()" (click)="logout()"><app-icon name="logout" [size]="18" /></button></div>@if (error()) { <span class="wm-account-error" role="alert">{{ error() }}</span> }`
})
export class WorkspaceAccount {
  private readonly profiles = inject(WorkspaceApi);
  readonly photoBusy = signal(false); readonly photoError = signal('');
  async usePhoto(): Promise<void> {
    if (this.photoBusy()) return; this.photoBusy.set(true); this.photoError.set('');
    try { if (await this.auth.useGooglePhoto()) { await this.profiles.syncProfile(); if (!this.avatarUrl()) this.photoError.set('Le compte Google associé ne fournit pas encore de photo.'); } }
    catch (error) { this.photoError.set(authErrorMessage(error)); }
    finally { this.photoBusy.set(false); }
  }
  readonly auth = inject(AuthService); private readonly router = inject(Router);
  readonly name = computed(() => String(this.auth.user()?.user_metadata['full_name'] || this.auth.user()?.email || 'Mon compte'));
  // Photo fournie par le compte Google connecté.
  readonly avatarUrl = computed(() => accountAvatar( this.auth.user() ));
  readonly initials = computed(() => initials(this.name())); readonly busy = signal(false); readonly error = signal('');
  async logout(): Promise<void> { if (this.busy()) return; this.busy.set(true); try { await this.auth.signOut(); await this.router.navigateByUrl('/auth/login'); } catch { this.error.set('Déconnexion impossible. Réessayez.'); } finally { this.busy.set(false); } }
}
