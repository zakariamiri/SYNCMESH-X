import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../auth/auth.service';

/** Keep existing global links and OAuth callbacks inside the selected workspace. */
export const workspaceContextGuard: CanActivateFn = async route => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await auth.initialize();
  const userId = auth.user()?.id;
  if (!userId) return true;
  try {
    if (route.url?.length === 1 && route.url[0].path === 'meetings' && route.queryParams['google'] === 'connected') {
      const key = 'meshx-meeting-return:' + userId;
      const saved = sessionStorage.getItem(key);
      if (saved) {
        sessionStorage.removeItem(key);
        const scope = JSON.parse(saved);
        const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
        if (typeof scope.workspaceId === 'string' && uuid.test(scope.workspaceId) &&
            typeof scope.projectId === 'string' && uuid.test(scope.projectId)) {
          return router.createUrlTree(['/workspaces', scope.workspaceId, 'projects', scope.projectId, 'meetings'], {
            queryParams: route.queryParams
          });
        }
      }
    }
    const workspaceId = sessionStorage.getItem(`meshx-active-workspace:${userId}`);
    if (workspaceId && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(workspaceId)) {
      return router.createUrlTree(['/workspaces', workspaceId, ...route.url.map(segment => segment.path)], {
        queryParams: route.queryParams, fragment: route.fragment ?? undefined
      });
    }
  } catch { /* A workspace must be selected before opening a module. */ }
  return router.createUrlTree(['/workspaces']);
};
