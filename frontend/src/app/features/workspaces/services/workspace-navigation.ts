import { computed, Injectable, Signal, signal } from '@angular/core';
export interface ProjectBreadcrumb { workspaceId: string; projectId: string; name: string; canManage: boolean; }
@Injectable()
export class WorkspaceNavigation {
 private readonly source = signal<Signal<ProjectBreadcrumb | null> | null>(null);
 readonly project = computed(() => this.source()?.() ?? null);
 connect(source: Signal<ProjectBreadcrumb | null>): () => void {
  this.source.set(source);
  return () => { if (this.source() === source) this.source.set(null); };
 }
}
