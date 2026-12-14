import { provideHttpClient } from '@angular/common/http';
import { Routes } from '@angular/router';
import { WorkspaceService } from './services/workspace.service';
import { WorkspaceStore } from './services/workspace.store';
import { WorkspaceUi } from './services/workspace-ui';
import { ProjectService } from '../projects/services/project.service';
import { WorkspaceFeature } from './workspace-feature';

export const workspaceRoutes: Routes = [{ path: '', component: WorkspaceFeature, providers: [provideHttpClient(), WorkspaceService, WorkspaceStore, WorkspaceUi, ProjectService], children: [
  { path: '', pathMatch: 'full', title: 'Mes espaces de travail · SyncMesh X', loadComponent: () => import('./pages/workspaces-list').then(m => m.WorkspacesList) },
  { path: ':workspaceId', loadComponent: () => import('./workspace-layout').then(m => m.WorkspaceLayoutComponent), children: [
    { path: '', pathMatch: 'full', redirectTo: 'projects' },
    { path: 'projects', loadChildren: () => import('../projects/project.routes').then(m => m.projectRoutes) },
    { path: 'documents', title: 'Documents · MeshX', loadComponent: () => import('../documents/documents-page').then(m => m.DocumentsPage) },
    { path: 'documents/:documentId/edit', title: 'Éditeur de documents · MeshX',
      canDeactivate: [(page: { canCloseEditor(): boolean }) => page.canCloseEditor()],
      loadComponent: () => import('../documents/documents-page').then(m => m.DocumentsPage) },
    { path: 'meetings/:meetingId', pathMatch: 'full', redirectTo: 'projects' },
    { path: 'meetings', pathMatch: 'full', redirectTo: 'projects' },
    { path: 'overview', title: 'Vue d’ensemble · SyncMesh X', loadComponent: () => import('./pages/workspace-overview').then(m => m.WorkspaceOverview) },
    { path: 'members', title: 'Membres · SyncMesh X', loadComponent: () => import('./pages/workspace-members').then(m => m.WorkspaceMembers) },
    { path: 'settings', title: 'Paramètres · SyncMesh X', loadComponent: () => import('./pages/workspace-settings').then(m => m.WorkspaceSettings) }
  ] }
]}];
