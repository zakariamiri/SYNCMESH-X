import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, UrlTree } from '@angular/router';
import { authGuard, guestGuard } from './auth.guards';
import { AuthService } from './auth.service';
import { ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';

describe('Protected routes', () => {
  let signedIn: boolean;
  beforeEach(() => {
    signedIn = false;
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: AuthService, useValue: { initialize: async () => {}, user: () => signedIn ? { id: 'member-1' } : null } }] });
  });
  const run = (guard: typeof authGuard) => TestBed.runInInjectionContext(() => guard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot));
  it('redirects an anonymous visitor away from the workspace', async () => {
    const result = await run(authGuard); expect(TestBed.inject(Router).serializeUrl(result as UrlTree)).toBe('/auth/login');
  });
  it('allows an authenticated member to access the workspace', async () => { signedIn = true; expect(await run(authGuard)).toBeTrue(); });
  it('redirects signed-in members away from login', async () => { signedIn = true; const result = await run(guestGuard); expect(TestBed.inject(Router).serializeUrl(result as UrlTree)).toBe('/workspaces'); });
});
