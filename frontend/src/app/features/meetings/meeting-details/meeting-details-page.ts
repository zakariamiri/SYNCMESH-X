import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { JsonPipe } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { Icon } from '../../../shared/icon';
import { DashboardShell } from '../../../shared/dashboard-shell';
import { ProjectContextStore } from '../../projects/services/project-context.store';

interface MeetingDetails {
  id: string;
  projectId: string;
  createdBy: string;
  title: string;
  provider: string;
  providerMeetingId: string | null;
  joinUrl: string | null;
  status: string;
  linkStatus: string;
  startsAt: string | null;
  endsAt: string | null;
  createdAt: string;
  transcriptStatus: string;
  transcriptText: string | null;
  transcriptUpdatedAt: string | null;
  summaryStatus: string;
  summary: MeetingSummaryData | null;
}

@Component({
  selector: 'app-meeting-details-page',
  imports: [Icon, DashboardShell, JsonPipe],
  templateUrl: './meeting-details-page.html',
  styleUrl: './meeting-details-page.css'
})
export class MeetingDetailsPage {
  private readonly auth = inject(AuthService);
  private readonly project = inject(ProjectContextStore, { optional: true });
  private readonly scope = this.project?.scope() ?? null;
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  readonly meeting = signal<MeetingDetails | null>(null);
  readonly canManage = computed(() => {
    const creatorId = this.meeting()?.createdBy?.trim().toLowerCase();
    const userId = this.auth.user()?.id?.trim().toLowerCase();
    return !!creatorId && !!userId && creatorId === userId;
  });
  readonly participants = signal<MeetingParticipant[]>([]);
  readonly liveParticipants = signal<LiveMeetingParticipant[]>([]);
  readonly visibleParticipants = computed(() => this.participants().slice(0, 5));
  readonly participantModalOpen = signal(false);
  readonly participantQuery = signal('');
  readonly participantResults = signal<WorkspaceProfile[]>([]);
  readonly participantsLoading = signal(false);
  readonly liveParticipantsLoading = signal(false);
  readonly participantSearchLoading = signal(false);
  readonly addingParticipantId = signal<string | null>(null);
  readonly participantError = signal('');
  readonly liveParticipantError = signal('');
  readonly loading = signal(true);
  readonly error = signal('');
  readonly linkRetryBusy = signal(false);
  readonly transcriptUploading = signal(false);
  readonly transcriptFileName = signal('');
  readonly transcriptElapsedSeconds = signal(0);
  readonly summaryLoading = signal(false);
  readonly transcriptCancelBusy = signal(false);
  readonly summaryCancelBusy = signal(false);
  readonly contentClearBusy = signal(false);
  private transcriptAudioInput?: HTMLInputElement;
  private transcriptAbortController?: AbortController;
  private summaryAbortController?: AbortController;
  private transcriptRequestVersion = 0;
  private summaryRequestVersion = 0;
  private searchTimer?: ReturnType<typeof setTimeout>;
  private transcriptTimer?: number;
  private searchVersion = 0;

  constructor() {
    void this.loadMeeting();
    const statusRefreshTimer = window.setInterval(() => {
      if (!document.hidden) void this.refreshMeetingState();
    }, 30000);
    this.destroyRef.onDestroy(() => {
      window.clearInterval(statusRefreshTimer);
      if (this.transcriptTimer) window.clearInterval(this.transcriptTimer);
    });
  }

  private async refreshMeetingState(): Promise<void> {
    const current = this.meeting();
    if (!current || (current.status !== 'SCHEDULED'
      && current.status !== 'IN_PROGRESS'
      )) return;
    try {
      const updated = await this.api<MeetingDetails>(`/api/meetings/${encodeURIComponent(current.id)}`);
      if (!this.scope || updated.projectId === this.scope.projectId) {
        this.meeting.set(updated);
        if (updated.status === 'IN_PROGRESS') {
          void this.loadLiveParticipants(updated.id);
        }
      }
    } catch { /* The next poll or a manual reload can retry. */ }
  }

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
      this.restoreTranscriptProcessing(meeting);
      this.loading.set(false);
      void this.loadParticipants(meetingId);
      void this.loadLiveParticipants(meetingId);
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
    switch (status) {
      case 'SCHEDULED': return 'À venir';
      case 'IN_PROGRESS': return 'En cours';
      case 'COMPLETED': return 'Terminée';
      case 'CANCELLED': return 'Annulée';
      default: return status;
    }
  }

  providerLabel(provider: string): string {
    return provider === 'GOOGLE_MEET' ? 'Google Meet' : provider.replaceAll('_', ' ');
  }

  async retryMeetingLink(): Promise<void> {
    const meeting = this.meeting();
    if (!meeting || !this.canManage() || this.linkRetryBusy()) return;
    this.linkRetryBusy.set(true);
    this.error.set('');
    try {
      const updated = await this.api<MeetingDetails>(`/api/meetings/${encodeURIComponent(meeting.id)}/retry-link`, { method: 'POST' });
      this.meeting.set(updated);
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Impossible de réessayer la création du lien.');
    } finally { this.linkRetryBusy.set(false); }
  }

  openParticipants(): void {
    this.participantModalOpen.set(true);
    const meeting = this.meeting();
    if (meeting) void this.loadLiveParticipants(meeting.id);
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

  private async loadLiveParticipants(meetingId: string): Promise<void> {
    const current = this.meeting();
    if (!current || (current.status !== 'IN_PROGRESS' && current.status !== 'COMPLETED')) {
      this.liveParticipants.set([]);
      this.liveParticipantError.set('');
      return;
    }
    this.liveParticipantsLoading.set(true);
    this.liveParticipantError.set('');
    try {
      this.liveParticipants.set(await this.api<LiveMeetingParticipant[]>(
        `/api/meetings/${encodeURIComponent(meetingId)}/participants/live`));
    } catch (error) {
      this.liveParticipantError.set(error instanceof Error
        ? error.message
        : 'Impossible de charger les présences Google Meet.');
    } finally {
      this.liveParticipantsLoading.set(false);
    }
  }

  private restoreTranscriptProcessing(meeting: MeetingDetails): void {
    if (meeting.transcriptStatus !== 'PROCESSING') {
      this.stopTranscriptProgress();
      return;
    }
    this.transcriptUploading.set(true);
    if (!this.transcriptFileName()) this.transcriptFileName.set('Fichier audio');
    if (this.transcriptTimer) window.clearInterval(this.transcriptTimer);
    this.transcriptElapsedSeconds.set(0);
    this.transcriptTimer = window.setInterval(() => {
      this.transcriptElapsedSeconds.update(seconds => seconds + 1);
    }, 1000);
  }

  private stopTranscriptProgress(): void {
    if (this.transcriptTimer) {
      window.clearInterval(this.transcriptTimer);
      this.transcriptTimer = undefined;
    }
    this.transcriptUploading.set(false);
  }

  async summarizeMeeting(): Promise<void> {
    const meeting = this.meeting();
    if (!meeting || meeting.status !== 'COMPLETED' || meeting.transcriptStatus !== 'READY' || this.summaryLoading()) return;
    const requestVersion = ++this.summaryRequestVersion;
    const controller = new AbortController();
    this.summaryAbortController = controller;
    this.summaryLoading.set(true);
    this.error.set('');
    try {
      const updated = await this.api<MeetingDetails>(
        `/api/meetings/${encodeURIComponent(meeting.id)}/summary`, { method: 'POST', signal: controller.signal });
      if (requestVersion === this.summaryRequestVersion) this.meeting.set(updated);
    } catch (error) {
      if (!this.isAbortError(error) && requestVersion === this.summaryRequestVersion)
        this.error.set(error instanceof Error ? error.message : 'Impossible de générer le résumé.');
    } finally {
      if (requestVersion === this.summaryRequestVersion) {
        this.summaryAbortController = undefined;
        this.summaryLoading.set(false);
      }
    }
  }

  async cancelSummary(): Promise<void> {
    const meeting = this.meeting();
    if (!meeting || this.summaryCancelBusy()) return;
    this.summaryRequestVersion++;
    this.summaryAbortController?.abort();
    this.summaryAbortController = undefined;
    this.summaryLoading.set(false);
    this.summaryCancelBusy.set(true);
    try {
      this.meeting.set(await this.api<MeetingDetails>(
        `/api/meetings/${encodeURIComponent(meeting.id)}/summary/cancel`, { method: 'POST' }));
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Impossible d’annuler la génération du résumé.');
    } finally {
      this.summaryCancelBusy.set(false);
    }
  }

  async refreshTranscript(): Promise<void> {
    const meeting = this.meeting();
    if (!meeting || meeting.status !== 'COMPLETED') return;
    try {
      const updated = await this.api<MeetingDetails>(
        `/api/meetings/${encodeURIComponent(meeting.id)}/transcript/refresh`, { method: 'POST' });
      this.meeting.set(updated);
      this.restoreTranscriptProcessing(updated);
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Impossible de récupérer la transcription.');
    }
  }

  chooseTranscriptAudio(input: HTMLInputElement): void {
    this.transcriptAudioInput = input;
    input.click();
  }

  async uploadTranscriptAudio(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    const meeting = this.meeting();
    if (!file || !meeting || meeting.status !== 'COMPLETED') return;

    const requestVersion = ++this.transcriptRequestVersion;
    const controller = new AbortController();
    this.transcriptAbortController = controller;
    this.transcriptUploading.set(true);
    this.transcriptFileName.set(file.name);
    this.transcriptElapsedSeconds.set(0);
    if (this.transcriptTimer) window.clearInterval(this.transcriptTimer);
    this.transcriptTimer = window.setInterval(() => {
      this.transcriptElapsedSeconds.update(seconds => seconds + 1);
    }, 1000);
    this.error.set('');
    try {
      const form = new FormData();
      form.append('audio', file);
      form.append('language', '');
      const updated = await this.api<MeetingDetails>(
        `/api/meetings/${encodeURIComponent(meeting.id)}/transcript/audio`,
        { method: 'POST', body: form, signal: controller.signal });
      if (requestVersion === this.transcriptRequestVersion) {
        this.meeting.set(updated);
        this.restoreTranscriptProcessing(updated);
      }
    } catch (error) {
      if (!this.isAbortError(error) && requestVersion === this.transcriptRequestVersion)
        this.error.set(error instanceof Error ? error.message : 'Impossible de transcrire cet audio.');
    } finally {
      input.value = '';
      if (requestVersion === this.transcriptRequestVersion) {
        this.transcriptAbortController = undefined;
        if (this.transcriptTimer) {
          window.clearInterval(this.transcriptTimer);
          this.transcriptTimer = undefined;
        }
        this.transcriptUploading.set(false);
      }
    }
  }

  async cancelTranscription(): Promise<void> {
    const meeting = this.meeting();
    if (!meeting || this.transcriptCancelBusy()) return;
    this.transcriptRequestVersion++;
    this.transcriptAbortController?.abort();
    this.transcriptAbortController = undefined;
    this.transcriptUploading.set(false);
    if (this.transcriptTimer) {
      window.clearInterval(this.transcriptTimer);
      this.transcriptTimer = undefined;
    }
    this.transcriptCancelBusy.set(true);
    try {
      this.meeting.set(await this.api<MeetingDetails>(
        `/api/meetings/${encodeURIComponent(meeting.id)}/transcript/cancel`, { method: 'POST' }));
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Impossible d’annuler la transcription.');
    } finally {
      this.transcriptCancelBusy.set(false);
    }
  }

  async clearTranscriptContent(): Promise<void> {
    const meeting = this.meeting();
    if (!meeting || this.contentClearBusy() || !window.confirm('Supprimer la transcription et le résumé enregistrés pour cette réunion ?')) return;
    this.transcriptRequestVersion++;
    this.transcriptAbortController?.abort();
    this.transcriptAbortController = undefined;
    this.transcriptUploading.set(false);
    this.summaryRequestVersion++;
    this.summaryAbortController?.abort();
    this.summaryAbortController = undefined;
    this.summaryLoading.set(false);
    if (this.transcriptTimer) {
      window.clearInterval(this.transcriptTimer);
      this.transcriptTimer = undefined;
    }
    this.contentClearBusy.set(true);
    try {
      this.meeting.set(await this.api<MeetingDetails>(
        `/api/meetings/${encodeURIComponent(meeting.id)}/transcript`, { method: 'DELETE' }));
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Impossible de supprimer le contenu enregistré.');
    } finally {
      this.contentClearBusy.set(false);
    }
  }

  private isAbortError(error: unknown): boolean {
    return error instanceof DOMException && error.name === 'AbortError';
  }

  meetingSummary(value: MeetingSummaryData | string | null): MeetingSummaryView | null {
    if (!value) return null;
    try {
      const parsed = (typeof value === 'string' ? JSON.parse(value) : value) as unknown as Record<string, unknown>;
      if (!(typeof parsed['title'] === 'string' && typeof parsed['overview'] === 'string')) return null;
      const keyTopics = (Array.isArray(parsed['key_topics']) ? parsed['key_topics'] : Array.isArray(parsed['keyTopics']) ? parsed['keyTopics'] : []) as Array<Record<string, unknown>>;
      const actionItems = (Array.isArray(parsed['action_items']) ? parsed['action_items'] : Array.isArray(parsed['actionItems']) ? parsed['actionItems'] : []) as Array<Record<string, unknown>>;
      return {
        title: typeof parsed['title'] === 'string' ? parsed['title'] : undefined,
        language: typeof parsed['language'] === 'string' ? parsed['language'] : undefined,
        overview: typeof parsed['overview'] === 'string' ? parsed['overview'] : undefined,
        keyTopics: keyTopics.map(topic => ({
          topic: typeof topic['topic'] === 'string' ? topic['topic'] : 'Sujet',
          summary: typeof topic['summary'] === 'string' ? topic['summary'] : ''
        })).filter(topic => topic.topic || topic.summary),
        decisions: (Array.isArray(parsed['decisions']) ? parsed['decisions'] : []).filter((decision): decision is string => typeof decision === 'string'),
        actionItems: actionItems.map(item => ({
          task: typeof item['task'] === 'string' ? item['task'] : '',
          assignee: typeof item['assignee'] === 'string' ? item['assignee'] : null,
          deadline: typeof item['deadline'] === 'string' ? item['deadline'] : null
        })).filter(item => item.task),
        openQuestions: (Array.isArray(parsed['open_questions']) ? parsed['open_questions'] : Array.isArray(parsed['openQuestions']) ? parsed['openQuestions'] : []).filter((question): question is string => typeof question === 'string')
      };
    } catch {
      return null;
    }
  }

  summaryNeedsRegeneration(summary: MeetingSummaryData | null): boolean {
    return !summary || typeof summary.title !== 'string' || typeof summary.overview !== 'string';
  }

  formatTranscriptElapsed(): string {
    const seconds = this.transcriptElapsedSeconds();
    const minutes = Math.floor(seconds / 60);
    const remainder = seconds % 60;
    return minutes > 0
      ? `${minutes}m ${remainder.toString().padStart(2, '0')}s`
      : `${seconds}s`;
  }

  formatParticipantTime(value: string | null): string {
    if (!value) return 'Encore présent';
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? 'Heure indisponible'
      : new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short', timeStyle: 'short' }).format(date);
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
      signal: init.signal ?? AbortSignal.timeout(20 * 60 * 1000),
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
        ...(init.body && !(init.body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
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
interface LiveMeetingParticipant {
  providerParticipantId: string;
  participantType: string;
  providerUserId: string | null;
  email: string | null;
  displayName: string | null;
  earliestStartTime: string | null;
  latestEndTime: string | null;
}
interface MeetingSummaryView {
  title?: string;
  language?: string;
  overview?: string;
  keyTopics: Array<{ topic: string; summary: string }>;
  decisions: string[];
  actionItems: Array<{ task: string; assignee?: string | null; deadline?: string | null }>;
  openQuestions: string[];
}
interface MeetingSummaryData {
  title?: string;
  language?: string;
  overview?: string;
  key_topics?: Array<Record<string, unknown>>;
  keyTopics?: Array<Record<string, unknown>>;
  decisions?: unknown[];
  action_items?: Array<Record<string, unknown>>;
  actionItems?: Array<Record<string, unknown>>;
  open_questions?: unknown[];
  openQuestions?: unknown[];
  text?: string;
}
interface WorkspaceProfile { id: string; email: string | null; displayName: string; }
