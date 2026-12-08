import { Component, computed, input } from '@angular/core';
import { Icon } from '../../../shared/icon';
import { initials, WorkspaceColor, WorkspaceIcon } from '../models/workspace.model';
@Component({
  selector: 'wm-identity', imports: [Icon],
  template: `<span class="wm-identity" [attr.data-color]="color()" [class.wm-identity-large]="large()">@if (icon() === 'initials') { {{ monogram() }} } @else { <app-icon [name]="iconName()" [size]="large() ? 28 : 20" /> }</span>`
})
export class WorkspaceIdentity {
  readonly name = input('Workspace'); readonly color = input<WorkspaceColor>('forest'); readonly icon = input<WorkspaceIcon>('initials'); readonly large = input(false);
  readonly monogram = computed(() => initials(this.name()));
  readonly iconName = computed(() => ({ initials: 'users', users: 'users', layers: 'layers', briefcase: 'briefcase', globe: 'globe', folder: 'folder', document: 'document', calendar: 'calendar', board: 'board', shield: 'shield' } as const)[this.icon()]);
}
