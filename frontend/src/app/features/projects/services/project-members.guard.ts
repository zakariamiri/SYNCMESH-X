import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { ProjectService } from './project.service';
export const projectMembersGuard: CanActivateFn = route => {
 const api = inject(ProjectService); const router = inject(Router);
 const workspaceId = route.pathFromRoot.map(part => part.paramMap.get('workspaceId')).find(Boolean) || '';
 const projectId = route.pathFromRoot.map(part => part.paramMap.get('projectId')).find(Boolean) || '';
 const overview = router.createUrlTree(['/workspaces', workspaceId, 'projects', projectId]);
 return api.get(workspaceId, projectId).pipe(map(project => project.workspaceId === workspaceId && project.id === projectId && project.canManage ? true : overview), catchError(() => of(overview)));
};
