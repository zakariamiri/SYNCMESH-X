import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Observable, defer, switchMap } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';

export interface StoredFile {
  id: string;
  originalFilename: string;
  size: number;
  modifiedAt?: string | null;
  shared?: boolean;
}

export interface TrashedFile {
  id: string;
  originalFilename: string;
  size: number | null;
  deletedAt: string;
}

export interface FileShare {
  recipientId: string;
  sharedAt: string;
}

@Injectable()
export class FilesApi {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);

  private get baseUrl(): string {
    const params = this.route.snapshot.pathFromRoot;
    const workspace = params.find(route => route.paramMap.has('workspaceId'))?.paramMap.get('workspaceId');
    const project = params.find(route => route.paramMap.has('projectId'))?.paramMap.get('projectId');
    return workspace && project
      ? `/api/files/projects/${encodeURIComponent(workspace)}/${encodeURIComponent(project)}`
      : '/api/files';
  }

  private authorized<T>(request: (headers: HttpHeaders) => Observable<T>): Observable<T> {
    return defer(() => this.auth.accessToken()).pipe(
      switchMap(token => request(new HttpHeaders({ Authorization: `Bearer ${token}` })))
    );
  }

  list() {
    return this.authorized(headers => this.http.get<StoredFile[]>(this.baseUrl, { headers }));
  }

  upload(file: File) {
    const body = new FormData();
    body.append('file', file);
    return this.authorized(headers => this.http.post<StoredFile>(this.baseUrl, body, {
      headers, observe: 'events', reportProgress: true
    }));
  }

  content(id: string) {
    return this.authorized(headers => this.http.get(`${this.baseUrl}/${encodeURIComponent(id)}`, { headers, responseType: 'blob' }));
  }

  rename(id: string, filename: string) {
    return this.authorized(headers => this.http.patch<void>(`${this.baseUrl}/${encodeURIComponent(id)}`, null, {
      headers, params: { filename }
    }));
  }

  delete(id: string) {
    return this.authorized(headers => this.http.delete<void>(`${this.baseUrl}/${encodeURIComponent(id)}`, { headers }));
  }

  trash() {
    return this.authorized(headers => this.http.get<TrashedFile[]>(`${this.baseUrl}/trash`, { headers }));
  }

  restore(id: string) {
    return this.authorized(headers => this.http.post<void>(`${this.baseUrl}/trash/${encodeURIComponent(id)}/restore`, null, { headers }));
  }

  purge(id: string) {
    return this.authorized(headers => this.http.delete<void>(`/api/files/trash/${encodeURIComponent(id)}`, { headers }));
  }

  shares(id: string) {
    return this.authorized(headers => this.http.get<FileShare[]>(`/api/files/${encodeURIComponent(id)}/shares`, { headers }));
  }

  share(id: string, recipientId: string) {
    return this.authorized(headers => this.http.post<void>(`/api/files/${encodeURIComponent(id)}/shares`, null, {
      headers, params: { recipientId }
    }));
  }

  revokeShare(id: string, recipientId: string) {
    return this.authorized(headers => this.http.delete<void>(
      `/api/files/${encodeURIComponent(id)}/shares/${encodeURIComponent(recipientId)}`, { headers }
    ));
  }
}
