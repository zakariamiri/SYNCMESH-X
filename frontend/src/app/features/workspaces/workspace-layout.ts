import { Component, computed, DestroyRef, effect, HostListener, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute, NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';
import { Icon } from '../../shared/icon';
import { WorkspaceAccount } from './components/workspace-account';
import { WorkspaceIdentity } from './components/workspace-identity';
import { WorkspaceDialogs } from './components/workspace-dialogs';
import { WorkspaceMenu } from './components/workspace-menu';
import { WorkspaceNavigation } from './services/workspace-navigation';
import { PROJECT_NAVIGATION, projectNavigationFor } from '../projects/models/project-navigation';
import { WORKSPACE_NAVIGATION } from './models/workspace-navigation';
import { ROLE_LABELS } from './models/workspace.model';
import { WorkspaceStore } from './services/workspace.store';
import { WorkspaceUi } from './services/workspace-ui';
@Component({
  selector: 'app-workspace-layout', imports: [RouterLink, RouterLinkActive, RouterOutlet, Icon, WorkspaceAccount, WorkspaceIdentity, WorkspaceDialogs, WorkspaceMenu],
  providers: [WorkspaceNavigation], templateUrl: './workspace-layout.html', styleUrl: './workspace-layout.css', host: { class: 'wm wm-layout', '[class.wm-sidebar-collapsed]': 'sidebarCollapsed()' }
})
export class WorkspaceLayoutComponent implements OnInit {
  readonly store = inject(WorkspaceStore); readonly ui = inject(WorkspaceUi); readonly route = inject(ActivatedRoute); private readonly router = inject(Router); private readonly destroyRef = inject(DestroyRef);
  readonly navigation = WORKSPACE_NAVIGATION;
  private readonly headerNavigation = inject(WorkspaceNavigation);
  private readonly projectRoute = signal<{workspaceId: string; projectId: string} | null>(null);
  readonly projectBreadcrumb = computed(() => {
    const route = this.projectRoute(); if (!route || route.workspaceId !== this.store.current()?.id) return null;
    const project = this.headerNavigation.project();
    return project?.workspaceId === route.workspaceId && project.projectId === route.projectId ? project : {...route, name: 'Projet', canManage: false};
  });
  readonly projectNavigation = computed(() => projectNavigationFor(this.projectBreadcrumb()?.canManage === true));
  readonly sidebarCollapsed = signal(false);
  readonly projectSection = signal('');
  readonly mobileOpen = signal(false); readonly roles = ROLE_LABELS; readonly pageName = signal('Vue d’ensemble'); private id = '';
  constructor() { effect(() => { const workspace = this.store.current(); const user = this.store.auth.user(); if (workspace && user) { try { sessionStorage.setItem(`meshx-active-workspace:${user.id}`, workspace.id); } catch {} } }); }
  ngOnInit(): void {
    void this.store.loadList(); this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => { this.id = params.get('workspaceId') || ''; void this.store.loadWorkspace(this.id); this.mobileOpen.set(false); });
    this.updatePageName(); this.router.events.pipe(filter(event => event instanceof NavigationEnd), takeUntilDestroyed(this.destroyRef)).subscribe(() => { this.updatePageName(); this.mobileOpen.set(false); });
  }
  toggleSidebar(): void { this.sidebarCollapsed.update(collapsed => !collapsed); }
  workspaceLink(id: string): string[] { return ['/workspaces', id, 'projects']; }
  private updatePageName(): void {
    let snapshot = this.route.snapshot.firstChild; let projectId = '', section = '';
    while (snapshot) {
      projectId = snapshot.paramMap.get('projectId') || projectId;
      if (projectId) {
        const path = snapshot.routeConfig?.path;
        const item = PROJECT_NAVIGATION.find(item => item.path && item.path === path);
        if (item) section = item.label;
      }
      snapshot = snapshot.firstChild;
    }
    this.projectSection.set(section);
    this.projectRoute.set(projectId ? {workspaceId: this.route.snapshot.paramMap.get('workspaceId') || '', projectId} : null);
    this.pageName.set(this.router.url.includes('/projects') ? 'Projets' : this.router.url.includes('/members') ? 'Membres' : this.router.url.includes('/settings') ? 'Paramètres de l’espace' : this.router.url.includes('/overview') ? 'Vue d’ensemble' : 'Vue de l’espace');
  }
  retry(): void { void this.store.loadWorkspace(this.id); }
  @HostListener('document:keydown.escape') closeMobile(): void { this.mobileOpen.set(false); }
}
