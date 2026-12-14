import { provideHttpClient } from '@angular/common/http';
import { Routes } from '@angular/router';
import { ProjectFeature } from './project-feature';
import { projectMembersGuard } from './services/project-members.guard';
import { PROJECT_NAVIGATION } from './models/project-navigation';
// Documents et Réunions réutilisent les pages existantes dans le layout du projet.
const upcomingRoutes: Routes = PROJECT_NAVIGATION.filter(section => section.upcoming).map(section => ({
 path: section.path, title: section.label + ' · MeshX', data: { module: section.path }, canActivate: section.adminOnly ? [projectMembersGuard] : [],
 loadComponent: () => import('./pages/project-coming-soon/project-coming-soon').then(module => module.ProjectComingSoon)
}));
export const projectRoutes: Routes = [{ path: '', component: ProjectFeature, children: [
 { path: '', pathMatch: 'full', title: 'Projets · MeshX', loadComponent: () => import('./pages/projects-list/projects-list').then(module => module.ProjectsList) },
 { path: ':projectId', loadComponent: () => import('./layout/project-layout.component').then(module => module.ProjectLayoutComponent), children: [
  { path: '', pathMatch: 'full', title: 'Vue d’ensemble du projet · MeshX', loadComponent: () => import('./pages/project-overview/project-overview').then(module => module.ProjectOverview) },
  ...upcomingRoutes,
  { path: 'kanban', title: 'Kanban · MeshX', loadComponent: () => import('../kanban/pages/kanban-board').then(module => module.KanbanBoard) },
  { path: 'files', title: 'Fichiers du projet · MeshX', providers: [provideHttpClient()], loadComponent: () => import('../files/files-page').then(module => module.FilesPage) },
  { path: 'documents', title: 'Documents du projet · MeshX', loadComponent: () => import('../documents/documents-page').then(module => module.DocumentsPage) },
  { path: 'documents/:documentId/edit', title: 'Éditeur de documents · MeshX',
    canDeactivate: [(page: { canCloseEditor(): boolean }) => page.canCloseEditor()],
    loadComponent: () => import('../documents/documents-page').then(module => module.DocumentsPage) },
  { path: 'meetings', title: 'Réunions du projet · MeshX', loadComponent: () => import('../meetings/meetings-page').then(module => module.MeetingsPage) },
  { path: 'meetings/:meetingId', title: 'Réunion du projet · MeshX', loadComponent: () => import('../meetings/meeting-details/meeting-details-page').then(module => module.MeetingDetailsPage) },
  { path: 'members', title: 'Membres du projet · MeshX', canActivate: [projectMembersGuard], loadComponent: () => import('./pages/project-members/project-members').then(module => module.ProjectMembers) },
  { path: 'settings', title: 'Paramètres du projet · MeshX', loadComponent: () => import('./pages/project-settings/project-settings').then(module => module.ProjectSettings) }
 ] }
]}];
