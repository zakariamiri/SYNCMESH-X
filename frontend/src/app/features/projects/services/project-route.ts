import { ActivatedRoute } from '@angular/router';
import { combineLatest, distinctUntilChanged, map } from 'rxjs';
export function projectContext(route: ActivatedRoute) {
  return combineLatest(route.pathFromRoot.map(part => part.paramMap)).pipe(map(maps => ({
    workspaceId: maps.map(params => params.get('workspaceId')).find(Boolean) || '',
    projectId: maps.map(params => params.get('projectId')).find(Boolean) || ''
  })), distinctUntilChanged((a, b) => a.workspaceId === b.workspaceId && a.projectId === b.projectId));
}
