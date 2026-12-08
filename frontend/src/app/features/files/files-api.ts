import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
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

  private authorized<T>(request: (headers: HttpHeaders) => Observable<T>): Observable<T> {
    return defer(() => this.auth.accessToken()).pipe(
      switchMap(token => request(new HttpHeaders({ Authorization: `Bearer ${token}` })))
    );
  }

  list() {
    return this.authorized(headers => this.http.get<StoredFile[]>('/api/files', { headers }));
  }

  upload(file: File) {
    const body = new FormData();
    body.append('file', file);
    return this.authorized(headers => this.http.post<StoredFile>('/api/files', body, {
      headers, observe: 'events', reportProgress: true
    }));
  }

  content(id: string) {
    return this.authorized(headers => this.http.get(`/api/files/${encodeURIComponent(id)}`, { headers, responseType: 'blob' }));
  }

  delete(id: string) {
    return this.authorized(headers => this.http.delete<void>(`/api/files/${encodeURIComponent(id)}`, { headers }));
  }

  trash() {
    return this.authorized(headers => this.http.get<TrashedFile[]>('/api/files/trash', { headers }));
  }

  restore(id: string) {
    return this.authorized(headers => this.http.post<void>(`/api/files/trash/${encodeURIComponent(id)}/restore`, null, { headers }));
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
