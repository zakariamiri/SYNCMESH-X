import { Component, computed, effect, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthService, authErrorMessage } from '../../core/auth/auth.service';
import { Brand } from '../../shared/brand';
import { Icon } from '../../shared/icon';
import { WorkspaceApi, WorkspaceProfile } from '../../core/workspace/workspace-api';
import { Sidebar } from '../../shared/sidebar';
@Component({
  selector: 'app-workspace-page', imports: [Brand, Icon, RouterLink, Sidebar], templateUrl: './workspace-page.html', styleUrl: './workspace-page.css'
})
export class WorkspacePage {
  readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  readonly busy = signal(false); readonly error = signal('');
  private readonly api = inject(WorkspaceApi);
  readonly profile = signal<WorkspaceProfile | null>(null);
  readonly profileLoading = signal(false);
  readonly profileError = signal('');
  readonly name = computed(() => this.profile()?.displayName || this.auth.user()?.user_metadata['full_name'] || this.auth.user()?.user_metadata['name'] || this.auth.user()?.email?.split('@')[0] || 'Membre MeshX');
  readonly firstName = computed(() => this.name().split(' ')[0]);
  readonly initials = computed(() => this.name().split(/\s+/).slice(0, 2).map((n: string) => n[0]).join('').toUpperCase());
  readonly provider = computed(() => ({ google: 'Google', facebook: 'Facebook', x: 'X', twitter: 'X', email: 'Email et mot de passe' }[this.auth.user()?.app_metadata['provider'] as string] || 'Compte connecté'));
  constructor() {
    effect(() => { if (!this.auth.user()) void this.router.navigateByUrl('/auth/login', { replaceUrl: true }); });
    void this.loadProfile();
  }
  async loadProfile(): Promise<void> {
    if (this.profileLoading()) return;
    this.profileLoading.set(true); this.profileError.set('');
    try { this.profile.set(await this.api.syncProfile()); }
    catch (error) { this.profileError.set(error instanceof Error ? error.message : 'Votre profil est momentanément indisponible.'); }
    finally { this.profileLoading.set(false); }
  }
  async logout(): Promise<void> {
    if (this.busy()) return; this.busy.set(true); this.error.set('');
    try { await this.auth.signOut(); await this.router.navigateByUrl('/auth/login', { replaceUrl: true }); }
    catch (error) { this.error.set(authErrorMessage(error)); }
    finally { this.busy.set(false); }
  }
}
