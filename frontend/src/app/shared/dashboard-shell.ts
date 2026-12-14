import { Component, HostListener, inject, input, signal, ViewEncapsulation, DestroyRef } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ActivatedRoute } from '@angular/router';
import { NgTemplateOutlet } from '@angular/common';
import { WorkspaceAccount } from '../features/workspaces/components/workspace-account';
import { AuthService } from '../core/auth/auth.service';
import { Icon } from './icon';
import { Sidebar } from './sidebar';

interface TranscriptJob { id: string; title: string; transcriptStatus: string; }

@Component({
  selector: 'app-dashboard-shell', imports: [RouterLink, Sidebar, Icon, WorkspaceAccount, NgTemplateOutlet],
  template: `<ng-template #content><ng-content /></ng-template>
    @if (processingMeeting(); as job) {
      <a [routerLink]="['/meetings', job.id]" class="transcript-progress-banner" role="status">
        <app-icon name="loader" class="animate-spin" [size]="17" />
        <span><strong>Transcription en cours</strong> — {{ job.title }}</span>
        <span class="transcript-progress-action">Voir</span>
      </a>
    }
    @if (embedded) { <ng-container [ngTemplateOutlet]="content" /> } @else {
    <div class="wm wm-layout wm-module-layout">
    <a class="skip-link" href="#module-content">Aller au contenu</a>
    @if (mobileOpen()) { <button type="button" class="wm-mobile-backdrop" aria-label="Fermer la navigation" (click)="mobileOpen.set(false)"></button> }
    <app-sidebar [mobileOpen]="mobileOpen()" [showLogout]="false" (navigated)="mobileOpen.set(false)" />
    <div class="wm-main-panel"><header class="wm-internal-header">
      <button type="button" class="wm-icon-button wm-mobile-toggle" aria-label="Ouvrir la navigation" [attr.aria-expanded]="mobileOpen()" (click)="mobileOpen.set(!mobileOpen())"><app-icon name="menu" [size]="20" /></button>
      <nav class="wm-breadcrumb" aria-label="Fil d’Ariane"><a routerLink="/workspaces">Mes espaces</a><app-icon name="chevron" [size]="13" />
        @if (parentLabel()) { <a [routerLink]="parentLink()">{{ parentLabel() }}</a><app-icon name="chevron" [size]="13" /> }
        <strong>{{ title() }}</strong></nav><wm-account />
    </header>
    <main id="module-content" tabindex="-1" class="wm-content"><div class="wm-content-inner wm-module-content"><ng-container [ngTemplateOutlet]="content" /></div></main></div>
  </div> }`,
  styleUrls: ['../features/workspaces/styles/tokens-controls.css', '../features/workspaces/styles/layout.css', '../features/workspaces/styles/responsive.css', './dashboard-shell.css'],
  encapsulation: ViewEncapsulation.None
})
export class DashboardShell {
  readonly embedded = inject(ActivatedRoute).snapshot.pathFromRoot.some(route => route.paramMap.has('workspaceId'));
  readonly title = input.required<string>(); readonly parentLabel = input(''); readonly parentLink = input('/workspaces');
  readonly mobileOpen = signal(false);
  readonly processingMeeting = signal<TranscriptJob | null>(null);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    void this.startPolling();
    const timer = window.setInterval(() => void this.pollTranscriptJobs(), 5000);
    this.destroyRef.onDestroy(() => window.clearInterval(timer));
  }

  @HostListener('document:keydown.escape') closeNavigation(): void { this.mobileOpen.set(false); }

  private async startPolling(): Promise<void> {
    await this.auth.initialize();
    await this.pollTranscriptJobs();
  }

  private async pollTranscriptJobs(): Promise<void> {
    if (!this.auth.user()) return;
    try {
      const token = await this.auth.accessToken();
      const response = await fetch(`${this.auth.apiBaseUrl()}/api/meetings`, {
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
        signal: AbortSignal.timeout(10000)
      });
      if (!response.ok) return;
      const meetings = await response.json() as TranscriptJob[];
      this.processingMeeting.set(meetings.find(meeting => meeting.transcriptStatus === 'PROCESSING') ?? null);
    } catch { /* Retry on the next interval. */ }
  }
}
