import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './core/auth/auth.guards';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'auth/login' },
  { path: 'auth/login', title: 'Connexion · MeshX', canActivate: [guestGuard], loadComponent: () => import('./features/auth/auth-page').then(m => m.AuthPage), data: { mode: 'login' } },
  { path: 'auth/register', title: 'Créer un compte · MeshX', canActivate: [guestGuard], loadComponent: () => import('./features/auth/auth-page').then(m => m.AuthPage), data: { mode: 'register' } },
  { path: 'auth/forgot-password', title: 'Retrouver votre accès · MeshX', loadComponent: () => import('./features/auth/auth-page').then(m => m.AuthPage), data: { mode: 'forgot' } },
  { path: 'auth/reset-password', title: 'Nouveau mot de passe · MeshX', loadComponent: () => import('./features/auth/auth-page').then(m => m.AuthPage), data: { mode: 'reset' } },
  { path: 'auth/callback', title: 'Connexion en cours · MeshX', loadComponent: () => import('./features/auth/auth-callback').then(m => m.AuthCallback) },
  { path: 'workspace', title: 'Mon espace · MeshX', canActivate: [authGuard], loadComponent: () => import('./features/workspace/workspace-page').then(m => m.WorkspacePage) },

  { path: 'meetings/:meetingId', title: 'Réunion · MeshX', canActivate: [authGuard], loadComponent: () => import('./features/meetings/meeting-details/meeting-details-page').then(m => m.MeetingDetailsPage) },
  
  { path: 'meetings', title: 'Réunions · MeshX', canActivate: [authGuard], loadComponent: () => import('./features/meetings/meetings-page').then(m => m.MeetingsPage) },
  { path: 'documents', title: 'Documents · MeshX', canActivate: [authGuard], loadComponent: () => import('./features/documents/documents-page').then(m => m.DocumentsPage) },
  { path: '**', redirectTo: 'auth/login' }
];
