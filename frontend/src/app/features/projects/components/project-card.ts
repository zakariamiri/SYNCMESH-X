import { AuthService } from '../../../core/auth/auth.service';
import { ProfileAvatar, accountAvatar } from '../../../shared/profile-avatar';
import { DatePipe } from '@angular/common';
import { Component, computed, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icon } from '../../../shared/icon';
import { WorkspaceMenu } from '../../workspaces/components/workspace-menu';
import { Project, ProjectParticipantPreview, ProjectTeamPreview } from '../models/project.model';
import { initials } from '../../workspaces/models/workspace.model';
@Component({ selector: 'pm-project-card', imports: [DatePipe, RouterLink, Icon, WorkspaceMenu, ProfileAvatar], templateUrl: './project-card.html', styleUrl: './project-card.css' })
export class ProjectCard {
  readonly project = input.required<Project>(); readonly edit = output<Project>(); readonly archive = output<Project>(); readonly restore = output<Project>();
  private readonly auth = inject(AuthService);
  photoFor(member: ProjectParticipantPreview): string | null { return member.avatarUrl || (member.userId === this.auth.user()?.id ? accountAvatar(this.auth.user()) : null); }
  readonly team = input<ProjectTeamPreview | null>(null);
  readonly memberInitials = initials;
  readonly moreMembers = computed(() => Math.max(0, (this.team()?.totalMembers ?? 0) - (this.team()?.members.length ?? 0)));
  readonly monogram = computed(() => initials(this.project().name));
  readonly tone = computed(() => ['forest', 'orange', 'sand'][Array.from(this.project().id).reduce((sum, character) => sum + character.charCodeAt(0), 0) % 3]);
  close(event: Event): void { (event.currentTarget as HTMLElement).closest('details')?.removeAttribute('open'); }
}
