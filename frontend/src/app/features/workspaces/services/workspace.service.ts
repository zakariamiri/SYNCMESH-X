import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, defer, Observable, switchMap, throwError, timeout } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { Workspace, WorkspaceInput, WorkspaceInvitation, WorkspaceMember, WorkspaceRole } from '../models/workspace.model';

export class WorkspaceApiError extends Error { constructor(message: string, readonly status: number) { super(message); } }
@Injectable({ providedIn: 'root' })
export class WorkspaceService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private request<T>(method: string, path: string, body?: unknown): Observable<T> {
    return defer(() => this.auth.accessToken()).pipe(
      switchMap(token => this.http.request<T>(method, `${this.auth.apiBaseUrl()}/api/workspaces${path}`, {
        body, headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' }
      })), timeout(15000), catchError((error: unknown) => {
        const status = error instanceof HttpErrorResponse ? error.status : (error as { code?: string })?.code === 'session_missing' ? 401 : 0;
        const detail = error instanceof HttpErrorResponse && typeof error.error?.detail === 'string' ? error.error.detail : null;
        const fallback = status === 401 ? 'Votre session a expiré. Reconnectez-vous.' : status === 403 ? 'Vous n’avez pas les droits nécessaires.'
          : status === 404 ? 'Cet espace est introuvable ou ne vous est plus accessible.' : status === 409 ? 'Les données ont changé. Actualisez puis réessayez.'
          : status === 400 ? 'Vérifiez les informations du formulaire.' : 'Impossible de joindre vos espaces. Vérifiez votre connexion et réessayez.';
        return throwError(() => new WorkspaceApiError(status >= 400 && status < 500 && detail ? detail : fallback, status));
      })
    );
  }
  list() { return this.request<Workspace[]>('GET', ''); }
  get(id: string) { return this.request<Workspace>('GET', `/${id}`); }
  create(input: WorkspaceInput) { return this.request<Workspace>('POST', '', input); }
  update(id: string, input: WorkspaceInput) { return this.request<Workspace>('PUT', `/${id}`, input); }
  archive(id: string, archived: boolean) { return this.request<Workspace>('POST', `/${id}/${archived ? 'archive' : 'restore'}`); }
  delete(id: string, confirmationName: string) { return this.request<void>('DELETE', `/${id}`, { confirmationName }); }
  leave(id: string) { return this.request<void>('POST', `/${id}/leave`); }
  members(id: string) { return this.request<WorkspaceMember[]>('GET', `/${id}/members`); }
  role(id: string, userId: string, role: WorkspaceRole) { return this.request<void>('PATCH', `/${id}/members/${userId}/role`, { role }); }
  remove(id: string, userId: string) { return this.request<void>('DELETE', `/${id}/members/${userId}`); }
  invitations(id: string) { return this.request<WorkspaceInvitation[]>('GET', `/${id}/invitations`); }
  invite(id: string, email: string, role: WorkspaceRole) { return this.request<WorkspaceInvitation>('POST', `/${id}/invitations`, { email, role }); }
  cancel(id: string, invitationId: string) { return this.request<void>('DELETE', `/${id}/invitations/${invitationId}`); }
  myInvitations() { return this.request<WorkspaceInvitation[]>('GET', '/invitations'); }
  accept(id: string) { return this.request<Workspace>('POST', `/invitations/${id}/accept`); }
  decline(id: string) { return this.request<void>('POST', `/invitations/${id}/decline`); }
}
