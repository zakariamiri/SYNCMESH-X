import { provideHttpClient } from '@angular/common/http';
import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './core/auth/auth.guards';
import { workspaceContextGuard } from './core/workspace/workspace-context.guard';

export const routes: Routes = [
  { path: '', pathMatch: 'full', title: 'MeshX · Vos idées prennent vie, ensemble', loadComponent: () => import('./features/landing/landing-page').then(m => m.LandingPage) },
  { path: 'auth/login', title: 'Connexion · MeshX', canActivate: [guestGuard], loadComponent: () => import('./features/auth/auth-page').then(m => m.AuthPage), data: { mode: 'login' } },
  { path: 'auth/register', title: 'Créer un compte · MeshX', canActivate: [guestGuard], loadComponent: () => import('./features/auth/auth-page').then(m => m.AuthPage), data: { mode: 'register' } },
  { path: 'auth/forgot-password', title: 'Retrouver votre accès · MeshX', loadComponent: () => import('./features/auth/auth-page').then(m => m.AuthPage), data: { mode: 'forgot' } },
  { path: 'auth/reset-password', title: 'Nouveau mot de passe · MeshX', loadComponent: () => import('./features/auth/auth-page').then(m => m.AuthPage), data: { mode: 'reset' } },
  { path: 'auth/callback', title: 'Connexion en cours · MeshX', loadComponent: () => import('./features/auth/auth-callback').then(m => m.AuthCallback) },
  { path: 'workspace', pathMatch: 'full', redirectTo: 'workspaces' },
  { path: 'workspaces', canActivate: [authGuard], loadChildren: () => import('./features/workspaces/workspace.routes').then(m => m.workspaceRoutes) },

  { path: 'meetings/:meetingId', title: 'Réunion · MeshX', canActivate: [authGuard, workspaceContextGuard], loadComponent: () => import('./features/meetings/meeting-details/meeting-details-page').then(m => m.MeetingDetailsPage) },
  
  { path: 'meetings', title: 'Réunions · MeshX', canActivate: [authGuard, workspaceContextGuard], loadComponent: () => import('./features/meetings/meetings-page').then(m => m.MeetingsPage) },
  { path: 'documents', title: 'Documents · MeshX', canActivate: [authGuard, workspaceContextGuard], loadComponent: () => import('./features/documents/documents-page').then(m => m.DocumentsPage) },
  { path: 'files', title: 'Fichiers · MeshX', canActivate: [authGuard], providers: [provideHttpClient()], loadComponent: () => import('./features/files/files-page').then(m => m.FilesPage) },
  { path: '**', redirectTo: 'auth/login' }
];
