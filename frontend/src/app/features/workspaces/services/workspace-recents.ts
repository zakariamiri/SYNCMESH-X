import { computed, inject, Injectable, signal } from '@angular/core';
import { AuthService } from '../../../core/auth/auth.service';

const isWorkspaceId = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

@Injectable({ providedIn: 'root' })
export class WorkspaceRecents {
  private readonly auth = inject(AuthService);
  private readonly cache = signal<{ userId: string; ids: string[] }>({ userId: '', ids: [] });
  readonly ids = computed(() => {
    const userId = this.auth.user()?.id;
    if (!userId) return [];
    const cache = this.cache();
    return cache.userId === userId ? cache.ids : this.read(userId);
  });

  record(workspaceId: string): void {
    const userId = this.auth.user()?.id;
    if (!userId || !isWorkspaceId(workspaceId)) return;
    const ids = [workspaceId, ...this.ids().filter(id => id !== workspaceId)].slice(0, 6);
    this.cache.set({ userId, ids });
    try { localStorage.setItem(`meshx-recent-workspaces:${userId}`, JSON.stringify(ids)); } catch { /* Memory history remains available. */ }
  }

  private read(userId: string): string[] {
    try {
      const stored = localStorage.getItem(`meshx-recent-workspaces:${userId}`);
      if (stored) {
        const ids: unknown = JSON.parse(stored);
        return Array.isArray(ids) ? [...new Set(ids.filter(isWorkspaceId))].slice(0, 6) : [];
      }
      const active = sessionStorage.getItem(`meshx-active-workspace:${userId}`);
      return isWorkspaceId(active) ? [active] : [];
    } catch { return []; }
  }
}
