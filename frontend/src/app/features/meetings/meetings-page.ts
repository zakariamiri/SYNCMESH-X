import { Component, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService, authErrorMessage } from '../../core/auth/auth.service';
import { Icon } from '../../shared/icon';
import { DashboardShell } from '../../shared/dashboard-shell';
import { ProjectContextStore } from '../projects/services/project-context.store';

interface MeetingResult {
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
  selector: 'app-meetings-page',
  imports: [Icon, FormsModule, DashboardShell, RouterLink],
  templateUrl: './meetings-page.html',
  styleUrls: ['./meetings-page.css', './meetings-dashboard.css']
})
export class MeetingsPage {
  readonly auth = inject(AuthService);
  readonly project = inject(ProjectContextStore, { optional: true });
  private readonly scope = this.project?.scope() ?? null;
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  readonly connected = signal<boolean | null>(null);
  readonly checkingConnection = signal(false);
  readonly connectBusy = signal(false);
  readonly createBusy = signal(false);
  readonly logoutBusy = signal(false);
  readonly error = signal('');
  readonly notice = signal('');
  readonly meeting = signal<MeetingResult | null>(null);
  readonly projectId = signal(this.scope?.projectId ?? '');
  readonly meetingProvider = signal<'GOOGLE_MEET' | 'TEAMS' | 'ZOOM'>('GOOGLE_MEET');
  readonly providerMenuOpen = signal(false);
  readonly createModalOpen = signal(false);
  readonly createStep = signal(1);
  readonly startsAt = signal(defaultStartTime());
  readonly title = signal('Réunion de test');

  readonly meetings = signal<MeetingResult[]>([]);
  readonly loadingMeetings = signal(false);

  constructor() {
    effect(() => { if (!this.auth.user()) void this.router.navigateByUrl('/auth/login', { replaceUrl: true }); });
    if (this.route.snapshot.queryParamMap.get('google') === 'connected') {
      this.createModalOpen.set(true);
      this.createStep.set(2);
      this.notice.set('Votre compte Google est connecté. Vous pouvez créer une réunion.');
      void this.router.navigate([], { relativeTo: this.route, queryParams: {}, replaceUrl: true });
    }
    void this.refreshConnection();
    void this.getAllMeetings();
  }

  async refreshConnection(): Promise<void> {
    if (this.checkingConnection()) return;
    this.checkingConnection.set(true);
    this.error.set('');
    try {
      const result = await this.api<{ connected: boolean }>('/api/meetings/oauth/google/status');
      this.connected.set(result.connected);
    } catch (error) {
      this.connected.set(null);
      this.error.set(messageOf(error, 'Le statut Google est momentanément indisponible.'));
    } finally { this.checkingConnection.set(false); }
  }

  async connectGoogle(): Promise<void> {
    if (this.connectBusy()) return;
    this.connectBusy.set(true); this.error.set(''); this.notice.set('');
    try {
      const result = await this.api<{ authorizationUrl: string }>('/api/meetings/oauth/google/connect', { method: 'POST' });
      if (this.scope && this.auth.user()) {
        try { sessionStorage.setItem('meshx-meeting-return:' + this.auth.user()!.id, JSON.stringify(this.scope)); } catch { /* La connexion reste disponible sans stockage de session. */ }
      }
      window.location.assign(result.authorizationUrl);
    } catch (error) {
      this.error.set(messageOf(error, 'La connexion à Google n’a pas abouti.'));
      this.connectBusy.set(false);
    }
  }

  async createMeeting(): Promise<void> {
    if (this.createBusy()) return;
    const start = new Date(this.startsAt());
    if (!this.startsAt() || Number.isNaN(start.getTime())) {
      this.error.set('Saisissez une date et une heure de début valides.');
      return;
    }
    if (!isUuid(this.projectId().trim())) {
      this.error.set('Saisissez l’UUID du projet MeshX (format : xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx).');
      return;
    }
    if (!this.title().trim()) {
      this.error.set('Saisissez un nom pour cette réunion.');
      return;
    }
    this.createBusy.set(true); this.error.set(''); this.notice.set(''); this.meeting.set(null);
    try {
      const created = await this.api<MeetingResult>('/api/meetings', {
        method: 'POST',
        body: JSON.stringify({
          projectId: this.projectId().trim(),
          title: this.title().trim(),
          startsAt: start.toISOString()
        })
      });
      if (this.scope && created.projectId !== this.scope.projectId) throw new Error('Cette réunion ne correspond pas au projet sélectionné.');
      this.meeting.set(created);
      this.createModalOpen.set(false);
      this.createStep.set(1);
      this.meetings.update(current => [created, ...current.filter(item => item.id !== created.id)]);
      if (created.status === 'PENDING_LINK') await this.refreshMeeting(created.id);
      if (this.meeting()?.joinUrl) this.notice.set('La réunion est prête. Le lien Google Meet est disponible.');
      else this.notice.set('La réunion est créée. Google prépare encore le lien Meet.');
    } catch (error) {
      this.error.set(messageOf(error, 'La réunion n’a pas pu être créée.'));
    } finally { this.createBusy.set(false); }
  }

  openCreateModal(): void {
    this.error.set('');
    this.createStep.set(1);
    this.meetingProvider.set('GOOGLE_MEET');
    this.providerMenuOpen.set(false);
    this.startsAt.set(defaultStartTime());
    this.createModalOpen.set(true);
  }

  selectMeetingProvider(provider: 'GOOGLE_MEET' | 'TEAMS' | 'ZOOM'): void {
    if (provider !== 'GOOGLE_MEET') return;
    this.meetingProvider.set(provider);
    this.providerMenuOpen.set(false);
  }

  toggleProviderMenu(): void {
    this.providerMenuOpen.update(open => !open);
  }

  closeCreateModal(): void {
    if (this.createBusy()) return;
    this.createModalOpen.set(false);
    this.error.set('');
  }

  nextCreateStep(): void {
    if (this.createStep() === 1) {
      if (this.connected() !== true) {
        this.error.set('Connectez Google Meet pour continuer.');
        return;
      }
      this.error.set('');
      this.createStep.set(2);
      return;
    }
    if (!isUuid(this.projectId().trim())) {
      this.error.set('Saisissez un UUID de projet MeshX valide.');
      return;
    }
    if (!this.title().trim()) {
      this.error.set('Saisissez un nom pour cette réunion.');
      return;
    }
    this.error.set('');
    this.createStep.set(3);
  }

  previousCreateStep(): void {
    this.error.set('');
    this.createStep.update(step => Math.max(1, step - 1));
  }

  async getAllMeetings(): Promise<void> {
    if (this.loadingMeetings()) return;
    this.loadingMeetings.set(true);
    this.error.set('');
    try {
      const meetings = await this.api<MeetingResult[]>('/api/meetings');
      this.meetings.set(this.scope ? meetings.filter(item => item.projectId === this.scope!.projectId) : meetings);
    } catch (error) {
      this.error.set(messageOf(error, 'Impossible de récupérer les réunions.'));
    } finally { this.loadingMeetings.set(false); }
  }

  async refreshMeeting(id = this.meeting()?.id): Promise<void> {
    if (!id) return;
    this.error.set('');
    try {
      let current = await this.api<MeetingResult>(`/api/meetings/${encodeURIComponent(id)}`);
      for (let attempt = 0; current.status === 'PENDING_LINK' && attempt < 5; attempt++) {
        await new Promise(resolve => setTimeout(resolve, 1400));
        current = await this.api<MeetingResult>(`/api/meetings/${encodeURIComponent(id)}`);
        if (this.scope && current.projectId !== this.scope.projectId) throw new Error('Cette réunion ne correspond pas au projet sélectionné.');
        this.meeting.set(current);
        this.meetings.update(items => items.map(item => item.id === current.id ? current : item));
      }
      if (this.scope && current.projectId !== this.scope.projectId) throw new Error('Cette réunion ne correspond pas au projet sélectionné.');
      this.meeting.set(current);
      this.meetings.update(items => items.map(item => item.id === current.id ? current : item));
      this.notice.set(current.joinUrl ? 'Le lien Meet est prêt.' : 'Google prépare encore le lien. Vous pouvez vérifier à nouveau dans un instant.');
    } catch (error) { this.error.set(messageOf(error, 'Impossible de récupérer la réunion.')); }
  }

  async logout(): Promise<void> {
    if (this.logoutBusy()) return;
    this.logoutBusy.set(true); this.error.set('');
    try { await this.auth.signOut(); await this.router.navigateByUrl('/auth/login', { replaceUrl: true }); }
    catch (error) { this.error.set(authErrorMessage(error)); this.logoutBusy.set(false); }
  }

  formatCreatedAt(value: string): string {
    return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
  }

  private async api<T>(path: string, init: RequestInit = {}): Promise<T> {
    const token = await this.auth.accessToken();
    let response: Response;
    try {
      response = await fetch(`${this.auth.apiBaseUrl()}${path}`, {
        ...init,
        credentials: 'omit',
        signal: AbortSignal.timeout(20000),
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/json', ...(init.body ? { 'Content-Type': 'application/json' } : {}), ...init.headers }
      });
    } catch (error) {
      if (error instanceof TypeError || (error as { name?: string })?.name === 'TimeoutError') throw new Error('Le service de réunions est inaccessible. Vérifiez qu’il est démarré.');
      throw error;
    }
    if (!response.ok) {
      throw new Error(await responseError(response));
    }
    return await response.json() as T;
  }
}

function messageOf(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function defaultStartTime(): string {
  const value = new Date(Date.now() + 30 * 60 * 1000);
  value.setSeconds(0, 0);
  value.setMinutes(Math.ceil(value.getMinutes() / 5) * 5);
  const local = new Date(value.getTime() - value.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

async function responseError(response: Response): Promise<string> {
  const raw = await response.text();
  if (raw) {
    try {
      const body = JSON.parse(raw) as { detail?: string; message?: string; error?: string; title?: string; errors?: Record<string, unknown> };
      const detail = body.detail || body.message || body.error || body.title;
      if (detail) return `${detail} (HTTP ${response.status})`;
      if (body.errors) {
        const issues = Object.entries(body.errors).flatMap(([field, value]) =>
          Array.isArray(value) ? value.map(item => `${field}: ${String(item)}`) : [`${field}: ${String(value)}`]);
        if (issues.length) return `${issues.join(' · ')} (HTTP ${response.status})`;
      }
    } catch { return `${raw.slice(0, 300)} (HTTP ${response.status})`; }
  }
  return `La requête a échoué (HTTP ${response.status}).`;
}
