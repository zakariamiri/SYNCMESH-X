import { Component, HostListener, inject, input, signal, ViewEncapsulation } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ActivatedRoute } from '@angular/router';
import { NgTemplateOutlet } from '@angular/common';
import { WorkspaceAccount } from '../features/workspaces/components/workspace-account';
import { Icon } from './icon';
import { Sidebar } from './sidebar';

@Component({
  selector: 'app-dashboard-shell', imports: [RouterLink, Sidebar, Icon, WorkspaceAccount, NgTemplateOutlet],
  template: `<ng-template #content><ng-content /></ng-template>
    @if (embedded) { <ng-container [ngTemplateOutlet]="content" /> } @else {
    <div class="wm wm-layout wm-module-layout">
    <a class="skip-link" href="#module-content">Aller au contenu</a>
    @if (mobileOpen()) { <button type="button" class="wm-mobile-backdrop" aria-label="Fermer la navigation" (click)="mobileOpen.set(false)"></button> }
    <app-sidebar [mobileOpen]="mobileOpen()" [showLogout]="false" (navigated)="mobileOpen.set(false)" />
    <div class="wm-main-panel"><header class="wm-internal-header">
      <button type="button" class="wm-icon-button wm-mobile-toggle" aria-label="Ouvrir la navigation" [attr.aria-expanded]="mobileOpen()" (click)="mobileOpen.set(!mobileOpen())"><app-icon name="menu" [size]="20" /></button>
      <nav class="wm-breadcrumb" aria-label="Fil d’Ariane"><a routerLink="/workspaces">Mes espaces</a><app-icon name="chevron" [size]="13" />
        @if (parentLabel()) { <a [routerLink]="parentLink()">{{ parentLabel() }}</a><app-icon name="chevron" [size]="13" /> }
        <strong>{{ title() }}</strong></nav><wm-account />
    </header><main id="module-content" tabindex="-1" class="wm-content"><div class="wm-content-inner wm-module-content"><ng-container [ngTemplateOutlet]="content" /></div></main></div>
  </div> }`,
  styleUrls: ['../features/workspaces/styles/tokens-controls.css', '../features/workspaces/styles/layout.css', '../features/workspaces/styles/responsive.css', './dashboard-shell.css'],
  encapsulation: ViewEncapsulation.None
})
export class DashboardShell {
  readonly embedded = inject(ActivatedRoute).snapshot.pathFromRoot.some(route => route.paramMap.has('workspaceId'));
  readonly title = input.required<string>(); readonly parentLabel = input(''); readonly parentLink = input('/workspaces');
  readonly mobileOpen = signal(false);
  @HostListener('document:keydown.escape') closeNavigation(): void { this.mobileOpen.set(false); }
}
