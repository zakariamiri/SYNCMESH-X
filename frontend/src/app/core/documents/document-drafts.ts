import { Injectable } from '@angular/core';

export interface DocumentDraft {
  id: string;
  title: string;
  content: string;
}

@Injectable({ providedIn: 'root' })
export class DocumentDrafts {
  read(userId: string): DocumentDraft[] {
    const raw = localStorage.getItem(this.storageKey(userId));
    if (raw === null) return [];

    const drafts: unknown = JSON.parse(raw);
    if (!Array.isArray(drafts) || !drafts.every(draft =>
      draft && typeof draft.id === 'string' &&
      typeof draft.title === 'string' && typeof draft.content === 'string'
    )) {
      throw new Error('Invalid draft storage');
    }
    return drafts;
  }

  save(userId: string, draft: DocumentDraft): DocumentDraft[] {
    const drafts = [draft, ...this.read(userId).filter(item => item.id !== draft.id)];
    localStorage.setItem(this.storageKey(userId), JSON.stringify(drafts));
    return drafts;
  }

  private storageKey(userId: string): string {
    return `meshx:document-drafts:v1:${userId}`;
  }
}
