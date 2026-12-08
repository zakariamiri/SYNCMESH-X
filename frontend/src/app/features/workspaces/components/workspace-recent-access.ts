import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icon } from '../../../shared/icon';
import { WorkspaceStore } from '../services/workspace.store';
import { WorkspaceRecents } from '../services/workspace-recents';
import { WorkspaceIdentity } from './workspace-identity';
import { WorkspaceMenu } from './workspace-menu';

@Component({
  selector: 'wm-recent-access', imports: [RouterLink, Icon, WorkspaceIdentity, WorkspaceMenu],
  template: `<details wmMenu class="wm-recent-access">
    <summary aria-label="Accès récents" title="Accès récents"><app-icon name="clock" [size]="17" /><span>Accès récents</span><app-icon name="down" [size]="13" /></summary>
    <div class="wm-recents-panel"><p class="wm-recents-title">DERNIERS ESPACES CONSULTÉS</p>
      @if (store.loading()) { <p class="wm-recents-empty" role="status">Chargement…</p> }
      @else if (store.error()) { <p class="wm-recents-empty">Les accès récents sont momentanément indisponibles.</p> }
      @else { @for (workspace of entries(); track workspace.id) {
        <a [routerLink]="['/workspaces', workspace.id]" (click)="close($event)"><wm-identity [name]="workspace.name" [color]="workspace.color" [icon]="workspace.icon" /><span>{{ workspace.name }}@if (workspace.archived) { <small>Archivé</small> }</span><app-icon name="arrowUp" [size]="15" /></a>
      } @empty { <p class="wm-recents-empty">Vos espaces consultés apparaîtront ici.</p> } }
    </div>
  </details>`,
  styleUrl: './workspace-recent-access.css'
})
export class WorkspaceRecentAccess {
  readonly store = inject(WorkspaceStore);
  private readonly recents = inject(WorkspaceRecents);
  readonly entries = computed(() => {
    const workspaces = new Map(this.store.workspaces().map(workspace => [workspace.id, workspace]));
    return this.recents.ids().flatMap(id => { const workspace = workspaces.get(id); return workspace ? [workspace] : []; });
  });
  close(event: Event): void { (event.currentTarget as HTMLElement).closest('details')?.removeAttribute('open'); }
}
