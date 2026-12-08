import { inject, Injectable } from '@angular/core';
import { AuthService } from '../auth/auth.service';

@Injectable({ providedIn: 'root' })
export class DocumentsApi {
  private readonly auth = inject(AuthService);

  async create(workspaceId: string, title: string, content: string): Promise<number> {
    const token = await this.auth.accessToken();
    const response = await fetch('/api/documents', {
      method: 'POST',
      credentials: 'omit',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ workspaceId, title, content }),
      signal: AbortSignal.timeout(10000)
    });
    return response.status;
  }
}
