import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { Icon } from './icon';
import { AuthService, authErrorMessage } from '../core/auth/auth.service';

@Component({
  selector: 'app-sidebar',
  imports: [Icon, RouterLink, RouterLinkActive],
  host: {
    class: 'block min-h-full box-border max-[700px]:fixed max-[700px]:inset-x-0 max-[700px]:bottom-0 max-[700px]:z-50 max-[700px]:h-[calc(64px+env(safe-area-inset-bottom))] max-[700px]:min-h-0 max-[700px]:pb-[env(safe-area-inset-bottom)]',
    '(window:keydown)': 'onKeydown($event)',
    '(window:resize)': 'updateViewport()'
  },
  template: `
    <aside
      aria-label="Navigation principale"
      class="sticky top-0 box-border flex h-dvh min-h-[480px] flex-col gap-3.5 overflow-hidden border-r border-[#e1ded3] bg-[#f0e9dc] py-3.5 text-[#304b32] transition-[width] duration-200 ease-in-out
             max-[700px]:relative max-[700px]:top-auto max-[700px]:h-full max-[700px]:min-h-0 max-[700px]:w-full max-[700px]:flex-row max-[700px]:items-center max-[700px]:border-r-0 max-[700px]:border-t max-[700px]:px-2 max-[700px]:py-1"
      [class]="collapsed() && !smallScreen() ? 'w-[76px] px-2.5' : 'w-56 px-3'">

      <!-- Header: logo + toggle icon -->
      <div class="flex h-16 items-center gap-2 max-[700px]:hidden"
           [class]="collapsed() ? 'justify-center' : 'justify-between'">

        <a routerLink="/workspace" aria-label="MeshX, mon espace"
           class="min-w-0 flex-1 items-center justify-start overflow-hidden max-[700px]:h-[42px] max-[700px]:w-[58px] max-[700px]:flex-none"
           [class]="collapsed() ? 'hidden max-[700px]:flex' : 'flex'">
          <img src="/brand/meshx-logo_1.png" alt="MeshX"
               class="h-[116px] w-[116px] max-w-none object-contain max-[700px]:h-[92px] max-[700px]:w-[92px]" />
        </a>

       <button type="button" (click)="toggle()"
  aria-controls="sidebar-nav"
  [attr.aria-expanded]="!collapsed()"
  [attr.aria-label]="collapsed() ? 'Développer le menu' : 'Réduire le menu'"
  [title]="(collapsed() ? 'Développer le menu' : 'Réduire le menu') + ' (Ctrl+B)'"
  class="flex h-9 w-9 flex-none cursor-pointer items-center justify-center rounded-[9px] text-[#52694d] transition-colors
         hover:bg-[#e6eadb] active:bg-[#dfe8d5]
         focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#52694d]
         max-[700px]:h-10 max-[700px]:w-10">
  <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24"
       fill="none" stroke="currentColor" stroke-width="1.75"
       stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <rect x="3" y="3" width="18" height="18" rx="2.5" />
    <path d="M9 3v18" />
  </svg>
</button>
      </div>

      <nav id="sidebar-nav"
           class="grid gap-1.5 max-[700px]:flex max-[700px]:h-full max-[700px]:w-full max-[700px]:flex-1 max-[700px]:items-center max-[700px]:justify-evenly max-[700px]:gap-1">
        @for (item of navItems; track item.path) {
          <a [routerLink]="item.path" routerLinkActive="active"
             [routerLinkActiveOptions]="{ exact: item.exact }"
             ariaCurrentWhenActive="page"
             [attr.aria-label]="item.label" [title]="item.label"
             class="flex min-h-11 items-center gap-[13px] whitespace-nowrap rounded-[9px] text-sm text-[#687363] no-underline transition-colors
                    hover:bg-[#e6eadb]
                    [&.active]:bg-[#dfe8d5] [&.active]:font-semibold [&.active]:text-[#36583a]
                    focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#52694d]
                    max-[700px]:h-full max-[700px]:min-h-0 max-[700px]:flex-1 max-[700px]:flex-col max-[700px]:gap-1 max-[700px]:justify-center max-[700px]:rounded-lg max-[700px]:px-1 max-[700px]:py-1 max-[700px]:text-[10px]"
             [class]="collapsed() && !smallScreen() ? 'justify-center px-0' : 'px-3'">
            <app-icon [name]="item.icon" [size]="19" class="shrink-0" />
            <span [class.hidden]="collapsed() && !smallScreen()">{{ item.label }}</span>
          </a>
        }
      </nav>

      <div class="mt-auto flex flex-col gap-2 max-[700px]:mt-0 max-[700px]:h-full max-[700px]:flex-row max-[700px]:items-center max-[700px]:border-l max-[700px]:border-[#e1ded3] max-[700px]:pl-1">
        @if (error()) {
          <p role="alert" class="px-1 text-xs text-red-700 max-[700px]:hidden" [class.hidden]="collapsed()">{{ error() }}</p>
        }
        <button type="button" (click)="logout()" [disabled]="logoutBusy()"
          aria-label="Se déconnecter" title="Se déconnecter"
          class="flex min-h-10 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-[9px] border border-[#ded8ca] bg-[#f7f2e9] px-3 text-sm text-[#52694d] transition-colors
                 hover:bg-[#e6eadb]
                 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#52694d]
                 disabled:cursor-not-allowed disabled:opacity-60
                 max-[700px]:h-12 max-[700px]:min-h-12 max-[700px]:w-12 max-[700px]:flex-none max-[700px]:rounded-lg max-[700px]:border-0 max-[700px]:bg-transparent max-[700px]:px-0">
          <app-icon name="logout" [size]="17" class="shrink-0" />
          <span class="max-[700px]:hidden" [class.hidden]="collapsed() && !smallScreen()">{{ logoutBusy() ? 'Déconnexion…' : 'Se déconnecter' }}</span>
        </button>
      </div>
    </aside>
  `
})
export class Sidebar {
  readonly navItems = [
    { path: '/workspace', label: 'Mon espace', icon: 'dashboard', exact: true },
    { path: '/documents', label: 'Documents', icon: 'document', exact: false },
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
    this.smallScreen.set(window.matchMedia('(max-width: 700px)').matches);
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
