import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { Icon } from '../../../shared/icon';
import { DashboardShell } from '../../../shared/dashboard-shell';
import { ProjectContextStore } from '../../projects/services/project-context.store';

interface MeetingDetails {
  id: string;
  projectId: string;
  title: string;
  provider: string;
  providerMeetingId: string;
  joinUrl: string | null;
  status: string;
  startsAt: string | null;
  endsAt: string | null;
  createdAt: string;
}

@Component({
  selector: 'app-meeting-details-page',
  imports: [Icon, DashboardShell],
  templateUrl: './meeting-details-page.html',
  styleUrl: './meeting-details-page.css'
})
export class MeetingDetailsPage {
  private readonly auth = inject(AuthService);
  private readonly project = inject(ProjectContextStore, { optional: true });
  private readonly scope = this.project?.scope() ?? null;
  private readonly route = inject(ActivatedRoute);
  readonly meeting = signal<MeetingDetails | null>(null);
  readonly participants = signal<MeetingParticipant[]>([]);
  readonly visibleParticipants = computed(() => this.participants().slice(0, 5));
  readonly participantModalOpen = signal(false);
  readonly participantQuery = signal('');
  readonly participantResults = signal<WorkspaceProfile[]>([]);
  readonly participantsLoading = signal(false);
  readonly participantSearchLoading = signal(false);
  readonly addingParticipantId = signal<string | null>(null);
  readonly participantError = signal('');
  readonly loading = signal(true);
  readonly error = signal('');
  private searchTimer?: ReturnType<typeof setTimeout>;
  private searchVersion = 0;

  constructor() { void this.loadMeeting(); }

  async loadMeeting(): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    const meetingId = this.route.snapshot.paramMap.get('meetingId');
    if (!meetingId) {
      this.error.set('La réunion demandée est introuvable.');
      this.loading.set(false);
      return;
    }

    try {
      const meeting = await this.api<MeetingDetails>(`/api/meetings/${encodeURIComponent(meetingId)}`);
      if (this.scope && meeting.projectId !== this.scope.projectId) throw new Error('Cette réunion ne fait pas partie du projet sélectionné.');
      this.meeting.set(meeting);
      await this.loadParticipants(meetingId);
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Impossible de charger les détails de la réunion.');
    } finally {
      this.loading.set(false);
    }
  }

  formatDate(value: string | null): string {
    if (!value) return 'Non renseignée';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? 'Non renseignée' : new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeStyle: 'short' }).format(date);
  }

  statusLabel(status: string): string {
    if (status === 'PENDING_LINK') return 'Lien en préparation';
    if (status === 'CREATED') return 'Créée';
    return status;
  }

  providerLabel(provider: string): string {
    return provider === 'GOOGLE_MEET' ? 'Google Meet' : provider.replaceAll('_', ' ');
  }

  openParticipants(): void {
    this.participantModalOpen.set(true);
    this.participantQuery.set('');
    this.participantResults.set([]);
    this.participantError.set('');
    this.participantSearchLoading.set(false);
    this.searchVersion++;
    if (this.searchTimer) clearTimeout(this.searchTimer);
  }

  closeParticipants(): void {
    this.participantModalOpen.set(false);
    this.participantSearchLoading.set(false);
    this.searchVersion++;
    if (this.searchTimer) clearTimeout(this.searchTimer);
  }

  onParticipantSearch(event: Event): void {
    const query = (event.target as HTMLInputElement).value.trim();
    this.participantQuery.set(query);
    this.participantError.set('');
    this.participantResults.set([]);
    const version = ++this.searchVersion;
    if (this.searchTimer) clearTimeout(this.searchTimer);
    if (query.length < 2) {
      this.participantSearchLoading.set(false);
      return;
    }
    this.participantSearchLoading.set(true);
    this.searchTimer = setTimeout(() => void this.searchWorkspaceProfiles(query, version), 250);
  }

  async addParticipant(profile: WorkspaceProfile): Promise<void> {
    const meetingId = this.meeting()?.id;
    if (!meetingId || !profile.email || this.isParticipant(profile)) return;
    this.addingParticipantId.set(profile.id);
    this.participantError.set('');
    try {
      const participant = await this.api<MeetingParticipant>(`/api/meetings/${encodeURIComponent(meetingId)}/participants`, {
        method: 'POST',
        body: JSON.stringify({ email: profile.email, displayName: profile.displayName })
      });
      this.participants.update(current => current.some(item => item.id === participant.id || item.email.toLowerCase() === participant.email.toLowerCase())
        ? current
        : [...current, participant].sort((a, b) => a.displayName.localeCompare(b.displayName, 'fr')));
    } catch (error) {
      this.participantError.set(error instanceof Error ? error.message : 'Impossible d’ajouter ce participant.');
    } finally {
      this.addingParticipantId.set(null);
    }
  }
  async removeParticipant(participant: MeetingParticipant): Promise<void> {
    const meetingId = this.meeting()?.id;
    if (!meetingId) return;
    this.addingParticipantId.set(participant.id);
    this.participantError.set('');
    try {
      await this.api<void>(`/api/meetings/${encodeURIComponent(meetingId)}/participants/${encodeURIComponent(participant.id)}`, { method: 'DELETE' });
      this.participants.update(current => current.filter(item => item.id !== participant.id));
    } catch (error) {
      this.participantError.set(error instanceof Error ? error.message : 'Impossible de supprimer ce participant.');
    } finally {
      this.addingParticipantId.set(null);
    }
  }

  isParticipant(profile: WorkspaceProfile): boolean {
    return this.participants().some(item => item.email.toLowerCase() === (profile.email ?? '').toLowerCase());
  }

  initials(name: string): string {
    return name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase() || '?';
  }

  private async loadParticipants(meetingId: string): Promise<void> {
    this.participantsLoading.set(true);
    try {
      this.participants.set(await this.api<MeetingParticipant[]>(`/api/meetings/${encodeURIComponent(meetingId)}/participants`));
    } catch (error) {
      this.participantError.set(error instanceof Error ? error.message : 'Impossible de charger les participants.');
    } finally {
      this.participantsLoading.set(false);
    }
  }

  private async searchWorkspaceProfiles(query: string, version: number): Promise<void> {
    try {
      const result = await this.api<WorkspaceProfile[]>(`/api/workspace/profiles/search?q=${encodeURIComponent(query)}`);
      if (version === this.searchVersion) this.participantResults.set(result);
    } catch (error) {
      if (version === this.searchVersion) this.participantError.set(error instanceof Error ? error.message : 'La recherche de participants a échoué.');
    } finally {
      if (version === this.searchVersion) this.participantSearchLoading.set(false);
    }
  }

  private async api<T>(path: string, init: RequestInit = {}): Promise<T> {
    const token = await this.auth.accessToken();
    const response = await fetch(`${this.auth.apiBaseUrl()}${path}`, {
      ...init,
      credentials: 'omit',
      signal: AbortSignal.timeout(20000),
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        ...init.headers
      }
    });
    if (!response.ok) throw new Error(`La requête a échoué (HTTP ${response.status}).`);
    if (response.status === 204) return undefined as T;
    const body = await response.text();
    return body ? JSON.parse(body) as T : undefined as T;
  }
}

interface MeetingParticipant { id: string; email: string; displayName: string; }
interface WorkspaceProfile { id: string; email: string | null; displayName: string; }
