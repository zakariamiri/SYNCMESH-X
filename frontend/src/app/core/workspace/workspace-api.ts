import { inject, Injectable } from '@angular/core';
import { AuthService } from '../auth/auth.service';
import { accountAvatar } from '../../shared/profile-avatar';
export interface WorkspaceProfile { avatarUrl?: string | null; id: string; email: string | null; displayName: string; createdAt: string; updatedAt: string; }
@Injectable({ providedIn: 'root' })
export class WorkspaceApi {
  private readonly auth = inject(AuthService);
  async syncProfile(): Promise<WorkspaceProfile> {
    const token = await this.auth.accessToken();
    const photo = accountAvatar(this.auth.user());
    let response: Response;
    try {
      response = await fetch(`${this.auth.apiBaseUrl()}/api/workspace/me`, {
        method: 'POST', credentials: 'omit',
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/json', ...(photo ? { 'Content-Type': 'application/json' } : {}) },
        body: photo ? JSON.stringify({ avatarUrl: photo }) : undefined, signal: AbortSignal.timeout(12000)
      });
    } catch { throw new Error('Votre compte est connecté, mais votre profil est momentanément inaccessible. Réessayez dans un instant.'); }
    if (!response.ok) throw new Error(response.status === 401 ? 'Votre connexion n’a pas pu être vérifiée. Reconnectez-vous ou réessayez.' : 'Votre profil est momentanément indisponible. Réessayez dans un instant.');
    const profile = await response.json() as WorkspaceProfile;
    if (profile.id !== this.auth.user()?.id) throw new Error('Votre profil n’a pas pu être vérifié.');
    return profile;
  }
}
