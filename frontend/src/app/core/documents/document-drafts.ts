import { Injectable } from '@angular/core';
import type { ProjectScope } from '../../features/projects/models/project.model';

export interface DocumentDraft {
  id: string;
  title: string;
  content: string;
  richHtml?: string;
  includeContents?: boolean;
  updatedAt?: string;
}

@Injectable({ providedIn: 'root' })
export class DocumentDrafts {
  read(userId: string, scope?: ProjectScope): DocumentDraft[] {
    const raw = localStorage.getItem(this.storageKey(userId, scope));
    if (raw === null) return [];

    const drafts: unknown = JSON.parse(raw);
    if (!Array.isArray(drafts) || !drafts.every(draft =>
      draft && typeof draft.id === 'string' &&
      typeof draft.title === 'string' && typeof draft.content === 'string' &&
      (draft.richHtml === undefined || typeof draft.richHtml === 'string') &&
      (draft.updatedAt === undefined || typeof draft.updatedAt === 'string') &&
      (draft.includeContents === undefined || typeof draft.includeContents === 'boolean')
    )) {
      throw new Error('Invalid draft storage');
    }
    return drafts;
  }

  save(userId: string, draft: DocumentDraft, scope?: ProjectScope): DocumentDraft[] {
    const drafts = [draft, ...this.read(userId, scope).filter(item => item.id !== draft.id)];
    localStorage.setItem(this.storageKey(userId, scope), JSON.stringify(drafts));
    return drafts;
  }

  remove(userId: string, id: string, scope?: ProjectScope): DocumentDraft[] {
    const drafts = this.read(userId, scope).filter(draft => draft.id !== id);
    localStorage.setItem(this.storageKey(userId, scope), JSON.stringify(drafts));
    return drafts;
  }

  private storageKey(userId: string, scope?: ProjectScope): string {
    if (scope) return `meshx:document-drafts:v1:${userId}:workspace:${scope.workspaceId}:project:${scope.projectId}`;
    return `meshx:document-drafts:v1:${userId}`;
  }
}
