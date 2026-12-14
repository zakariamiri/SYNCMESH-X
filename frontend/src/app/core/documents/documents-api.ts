import { inject, Injectable } from '@angular/core';
import { AuthService } from '../auth/auth.service';

export interface SharedDocumentSummary {
  id: string;
  workspaceId: string;
  projectId: string | null;
  title: string;
  archivedAt: string | null;
  favorite: boolean;
  ownerId: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface SharedDocument extends Omit<SharedDocumentSummary, 'favorite'> {
  content: string;
  version: number;
  canEdit?: boolean | null;
}

export interface DocumentComment {
  id: string;
  authorId: string;
  parentId: string | null;
  body: string;
  createdAt: string;
  resolvedAt: string | null;
}

export interface DocumentRevision {
  id: string;
  authorId?: string | null;
  title: string;
  content: string;
  createdAt: string;
}

export type DocumentRestriction = 'INHERIT' | 'READ_ONLY' | 'BLOCKED';
export interface DocumentMemberPermission {
  userId: string;
  displayName: string;
  workspaceRole: string;
  restriction: DocumentRestriction;
}

@Injectable({ providedIn: 'root' })
export class DocumentsApi {
  private readonly auth = inject(AuthService);

  list(workspaceId: string): Promise<SharedDocumentSummary[]> {
    return this.request('', 'GET', undefined, new URLSearchParams({ workspaceId }));
  }

  read(id: string): Promise<SharedDocument> {
    return this.request('/' + id);
  }

  create(workspaceId: string, title: string, content: string, projectId?: string): Promise<SharedDocument> {
    return this.request('', 'POST', { workspaceId, projectId, title, content });
  }

  update(id: string, version: number, title: string, content: string): Promise<SharedDocument> {
    return this.request('/' + id, 'PATCH', { version, title, content });
  }

  favorite(id: string, favorite: boolean): Promise<void> {
    return this.request('/' + id + '/favorite', 'PUT', { favorite });
  }

  archive(id: string): Promise<SharedDocument> {
    return this.request('/' + id + '/archive', 'POST');
  }

  comments(id: string): Promise<DocumentComment[]> {
    return this.request('/' + id + '/comments');
  }

  comment(id: string, body: string, parentId: string | null): Promise<DocumentComment> {
    return this.request('/' + id + '/comments', 'POST', { body, parentId });
  }

  resolve(id: string, commentId: string): Promise<DocumentComment> {
    return this.request('/' + id + '/comments/' + commentId + '/resolve', 'POST');
  }

  history(id: string): Promise<DocumentRevision[]> {
    return this.request('/' + id + '/versions');
  }

  restore(id: string, revisionId: string, version: number): Promise<SharedDocument> {
    return this.request('/' + id + '/versions/' + revisionId + '/restore', 'POST', { version });
  }

  permissions(id: string): Promise<DocumentMemberPermission[]> {
    return this.request('/' + id + '/permissions');
  }

  setPermission(id: string, userId: string, restriction: DocumentRestriction): Promise<void> {
    return this.request('/' + id + '/permissions/' + userId, 'PUT', { restriction });
  }

  private async request<T>(path: string, method = 'GET', body?: object, query?: URLSearchParams): Promise<T> {
    const token = await this.auth.accessToken();
    const headers: Record<string, string> = { Authorization: 'Bearer ' + token };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const response = await fetch('/api/documents' + path + (query ? '?' + query : ''), {
      method, headers, credentials: 'omit', body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(12000)
    });
    if (!response.ok) {
      const messages: Record<number, string> = {
        401: 'Reconnectez-vous pour continuer.',
        403: 'Votre compte ne dispose pas des droits nécessaires.',
        404: 'Ce document ou cette ressource n’est plus disponible.',
        409: 'Le document ou le fil a changé. Rouvrez-le avant de réessayer.',
        503: 'La vérification des droits ou le service est indisponible.'
      };
      throw new Error(messages[response.status] ?? 'Document Service a répondu HTTP ' + response.status + '.');
    }
    return (response.status === 204 ? undefined : await response.json()) as T;
  }
}
