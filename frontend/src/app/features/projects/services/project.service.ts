import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, defer, from, map, mergeMap, Observable, of, switchMap, throwError, timeout, toArray } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { Project, ProjectInput, ProjectPage, ProjectQuery, ProjectTeam, ProjectTeamPreview } from '../models/project.model';
export class ProjectApiError extends Error { constructor(message: string, readonly status: number) { super(message); } }
@Injectable()
export class ProjectService {
  private readonly http = inject(HttpClient); private readonly auth = inject(AuthService);
  private request<T>(method: string, workspaceId: string, path = '', body?: unknown, params?: HttpParams): Observable<T> {
    return defer(() => this.auth.accessToken()).pipe(switchMap(token => this.http.request<T>(method,
      this.auth.apiBaseUrl() + '/api/workspaces/' + encodeURIComponent(workspaceId) + '/projects' + path,
      { body, params, headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' } })), timeout(15000), catchError((error: unknown) => {
      const status = error instanceof HttpErrorResponse ? error.status : (error as {code?: string})?.code === 'session_missing' ? 401 : 0;
      const detail = error instanceof HttpErrorResponse && typeof error.error?.detail === 'string' ? error.error.detail : null;
      const fallback = status === 401 ? 'Votre session a expiré. Reconnectez-vous.' : status === 403 ? 'Vous n’avez pas accès à cette action dans cet espace.' : status === 404 ? 'Ce projet ou cet espace n’est plus accessible.' : status === 409 ? 'Ce projet a changé. Actualisez ses informations avant de réessayer.' : status === 400 ? 'Vérifiez les champs du formulaire.' : 'Impossible de joindre les projets. Réessayez dans un instant.';
      return throwError(() => new ProjectApiError(status >= 400 && status < 500 && detail ? detail : fallback, status));
    }));
  }
  list(workspaceId: string, query: Partial<ProjectQuery> = {}) {
    const values = { search: '', status: 'ACTIVE', page: 0, size: 12, sort: 'updatedAt,desc', ...query };
    return this.request<ProjectPage>('GET', workspaceId, '', undefined, new HttpParams({ fromObject: values })).pipe(
      switchMap(page => this.completeTeams(workspaceId, page))
    );
  }
  private completeTeams(workspaceId: string, page: ProjectPage): Observable<ProjectPage> {
    if (!page.canManage || !Array.isArray(page.content) || !page.content.length) return of(page);
    const missing = page.content.filter(project => project.workspaceId === workspaceId && !page.teams?.[project.id]);
    if (!missing.length) return of(page);
    // Compatibilité : les affectations existent aussi sur /members.
    return from(missing).pipe(mergeMap(project => this.members(workspaceId, project.id).pipe(
      map(team => {
        if (team.project.id !== project.id || team.project.workspaceId !== workspaceId || !Array.isArray(team.people)) return null;
        const assigned = team.people.filter(person => person.assigned).map(person => ({ userId: person.userId, displayName: person.displayName || 'Membre MeshX', avatarUrl: person.avatarUrl }))
          .sort((left, right) => left.displayName.localeCompare(right.displayName, 'fr') || left.userId.localeCompare(right.userId));
        return { projectId: project.id, preview: { totalMembers: assigned.length, members: assigned.slice(0, 3) } };
      }),
      catchError(() => of(null))
    ), 3), toArray(), map(results => {
      const teams: Record<string, ProjectTeamPreview> = { ...page.teams };
      for (const result of results) if (result) teams[result.projectId] = result.preview;
      return { ...page, teams };
    }));
  }
  get(workspaceId: string, projectId: string) { return this.request<Project>('GET', workspaceId, '/' + encodeURIComponent(projectId)); }
  create(workspaceId: string, input: ProjectInput) { return this.request<Project>('POST', workspaceId, '', input); }
  update(project: Project, input: ProjectInput) { return this.request<Project>('PATCH', project.workspaceId, '/' + encodeURIComponent(project.id), { ...input, version: project.version }); }
  members(workspaceId: string, projectId: string) { return this.request<ProjectTeam>('GET', workspaceId, '/' + encodeURIComponent(projectId) + '/members'); }
  assignMember(project: Project, userId: string) { return this.request<ProjectTeam>('POST', project.workspaceId, '/' + encodeURIComponent(project.id) + '/members', { userId, version: project.version }); }
  removeMember(project: Project, userId: string) { return this.request<ProjectTeam>('DELETE', project.workspaceId, '/' + encodeURIComponent(project.id) + '/members/' + encodeURIComponent(userId), { version: project.version }); }
  archive(project: Project, archived: boolean) { return this.request<Project>('PATCH', project.workspaceId, '/' + encodeURIComponent(project.id) + (archived ? '/archive' : '/restore'), { version: project.version }); }
}
