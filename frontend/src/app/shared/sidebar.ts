import { Component, inject, input, output, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { Icon } from './icon';
import { AuthService, authErrorMessage } from '../core/auth/auth.service';

@Component({
  selector: 'app-sidebar',
  imports: [Icon, RouterLink, RouterLinkActive],
  host: { '(window:keydown)': 'onKeydown($event)', '(window:resize)': 'updateViewport()' },
  styleUrl: './sidebar.css',
  template: `
    <aside class="wm-sidebar wm-dashboard-sidebar" [class.compact]="collapsed() && !smallScreen()" [class.wm-sidebar-open]="mobileOpen()" aria-label="Navigation principale">
      <div class="sidebar-brand-row"><a routerLink="/workspaces" aria-label="MeshX, mes espaces" class="wm-wordmark wm-sidebar-brand sidebar-logo-link" (click)="navigated.emit()"><span class="wm-brand-logo"><img src="/brand/meshx-logo.png" alt="MeshX" width="2000" height="2000" /></span></a>
        <button type="button" class="wm-icon-button sidebar-collapse-button" aria-controls="sidebar-nav" [attr.aria-expanded]="!collapsed()" [attr.aria-label]="collapsed() ? 'Développer le menu' : 'Réduire le menu'" title="Réduire ou développer le menu (Ctrl+B)" (click)="toggle()"><app-icon [name]="collapsed() ? 'menu' : 'back'" [size]="17" /></button>
      </div>
      <p class="sidebar-caption">ESPACE DE COLLABORATION</p><nav id="sidebar-nav">
        @for (item of navItems; track item.path) { <a [routerLink]="item.path" routerLinkActive="active" [routerLinkActiveOptions]="{exact:item.exact}" ariaCurrentWhenActive="page" [attr.aria-label]="item.label" [title]="item.label" (click)="navigated.emit()"><app-icon [name]="item.icon" [size]="18" /><span class="sidebar-label">{{ item.label }}</span></a> }
      </nav>
      <div class="wm-sidebar-bottom"><a routerLink="/workspaces" (click)="navigated.emit()" title="Tous mes espaces"><app-icon name="back" [size]="16" /><span class="sidebar-label">Tous mes espaces</span></a><div class="wm-sidebar-note"><app-icon name="lock" [size]="16" /><p>Un espace privé.<br /><strong>Une équipe à vous.</strong></p></div>
        @if (showLogout()) { @if (error()) { <p role="alert" class="wm-danger-text">{{ error() }}</p> }<button type="button" class="wm-button wm-button-quiet sidebar-logout" aria-label="Se déconnecter" title="Se déconnecter" [disabled]="logoutBusy()" (click)="logout()"><app-icon name="logout" [size]="17" /><span class="sidebar-label">{{ logoutBusy() ? 'Déconnexion…' : 'Se déconnecter' }}</span></button> }
      </div>
    </aside>
  `
})
export class Sidebar {
  readonly mobileOpen = input(false); readonly showLogout = input(true); readonly navigated = output<void>();
  readonly navItems = [
    { path: '/workspaces', label: 'Mes espaces', icon: 'dashboard', exact: true },
    { path: '/documents', label: 'Documents', icon: 'document', exact: false },
    { path: '/files', label: 'Fichiers', icon: 'folder', exact: false },
    { path: '/meetings', label: 'Réunions', icon: 'calendar', exact: false }
  ] as const;

  readonly collapsed = signal(false);
  readonly smallScreen = signal(false);
  readonly logoutBusy = signal(false);
  readonly error = signal('');
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  constructor() {
    this.updateViewport();
    try { this.collapsed.set(localStorage.getItem('meshx-sidebar-collapsed') === 'true'); }
    catch { /* storage may be unavailable */ }
  }

  updateViewport(): void {
    this.smallScreen.set(window.matchMedia('(max-width: 850px)').matches);
  }

  onKeydown(event: KeyboardEvent): void {
    if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'b') return;
    const target = event.target as HTMLElement | null;
    if (target && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) return;
    event.preventDefault();
    this.toggle();
  }

  toggle(): void {
    const next = !this.collapsed();
    this.collapsed.set(next);
    try { localStorage.setItem('meshx-sidebar-collapsed', String(next)); }
    catch { /* navigation still works without persistence */ }
  }

  async logout(): Promise<void> {
    if (this.logoutBusy()) return;
    this.logoutBusy.set(true);
    this.error.set('');
    try {
      await this.auth.signOut();
      await this.router.navigateByUrl('/auth/login', { replaceUrl: true });
    } catch (error) {
      this.error.set(authErrorMessage(error));
      this.logoutBusy.set(false);
    }
  }
}
