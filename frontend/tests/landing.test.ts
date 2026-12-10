import '@angular/compiler';
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { DestroyRef, ElementRef, Injector, PLATFORM_ID, runInInjectionContext, signal } from '@angular/core';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { routes } from '../src/app/app.routes';
import { AuthService } from '../src/app/core/auth/auth.service';
import { LandingPage } from '../src/app/features/landing/landing-page';
import { LandingHeader } from '../src/app/features/landing/landing-header';
import { ProductPreview } from '../src/app/features/landing/product-preview';
import { CollaborationDemo } from '../src/app/features/landing/collaboration-demo';
import { WorkspacesList } from '../src/app/features/workspaces/pages/workspaces-list';
import { WorkspaceStore } from '../src/app/features/workspaces/services/workspace.store';
import { WorkspaceUi } from '../src/app/features/workspaces/services/workspace-ui';

test('the public homepage has no guard and preserves protected workspace/auth routes', () => {
  const home = routes.find(route => route.path === '');
  assert.ok(home?.loadComponent); assert.equal(home?.redirectTo, undefined);
  assert.equal(home?.canActivate, undefined);
  assert.ok(routes.find(route => route.path === 'workspaces')?.canActivate?.length);
  for (const path of ['auth/login', 'auth/register', 'auth/callback']) assert.ok(routes.find(route => route.path === path));
});
test('landing CTAs follow the real session and send connected users to workspace creation', () => {
  const user = signal<any>(null);
  const injector = Injector.create({ providers: [
    { provide: AuthService, useValue: { user } },
    { provide: ElementRef, useValue: { nativeElement: {} } },
    { provide: DestroyRef, useValue: { onDestroy: () => {} } },
    { provide: PLATFORM_ID, useValue: 'server' }
  ] });
  try {
    const page = runInInjectionContext(injector, () => new LandingPage());
    assert.equal(page.connected(), false); assert.equal(page.entry(), '/auth/register'); assert.equal(page.createQuery(), null);
    user.set({ id: 'member' });
    assert.equal(page.connected(), true); assert.equal(page.entry(), '/workspaces'); assert.deepEqual(page.createQuery(), { create: '1' });
    user.set(null); assert.equal(page.entry(), '/auth/register'); assert.equal(page.createQuery(), null);
    assert.doesNotThrow(() => page.ngAfterViewInit());
  } finally { injector.destroy(); }
});
test('workspace creation intent opens the existing editor and is removed without losing other query parameters', () => {
  const editor = signal<any>(undefined); const calls: any[] = []; let loaded = 0;
  const route = { snapshot: { queryParamMap: convertToParamMap({ create: '1', source: 'landing' }) } };
  const injector = Injector.create({ providers: [
    { provide: WorkspaceStore, useValue: { loadList: async () => { loaded++; }, auth: { user: signal(null) }, workspaces: signal([]) } },
    { provide: WorkspaceUi, useValue: { editor } },
    { provide: Router, useValue: { navigate: async (...args: any[]) => { calls.push(args); return true; } } },
    { provide: ActivatedRoute, useValue: route }
  ] });
  try {
    const page = runInInjectionContext(injector, () => new WorkspacesList()); page.ngOnInit();
    assert.equal(loaded, 1); assert.equal(editor(), null);
    assert.deepEqual(calls, [[[], { relativeTo: route, queryParams: { create: null }, queryParamsHandling: 'merge', replaceUrl: true }]]);
  } finally { injector.destroy(); }
});
test('normal workspace visits do not open a creation dialog', () => {
  const editor = signal<any>(undefined);
  const injector = Injector.create({ providers: [
    { provide: WorkspaceStore, useValue: { loadList: async () => {}, auth: { user: signal(null) }, workspaces: signal([]) } },
    { provide: WorkspaceUi, useValue: { editor } },
    { provide: Router, useValue: { navigate: () => { throw new Error('Unexpected navigation'); } } },
    { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({}) } } }
  ] });
  try { runInInjectionContext(injector, () => new WorkspacesList()).ngOnInit(); assert.equal(editor(), undefined); }
  finally { injector.destroy(); }
});
test('the Kanban preview can move a sample card and never writes a project', () => {
  const preview = new ProductPreview();
  assert.equal(preview.selected(), 'board'); assert.equal(preview.taskColumn(), 1);
  preview.moveTask(); assert.equal(preview.taskColumn(), 2);
  preview.moveTask(); assert.equal(preview.taskColumn(), 0);
  preview.moveTask(); assert.equal(preview.taskColumn(), 1);
  preview.selected.set('document'); assert.equal(preview.selected(), 'document');
});
test('the offline explanation cycles through connected, pending and reconnected states', () => {
  const demo = new CollaborationDemo();
  assert.equal(demo.status(), 'En ligne');
  demo.advance(); assert.equal(demo.status(), 'Hors ligne'); assert.match(demo.feedback(), /en attente/);
  demo.advance(); assert.equal(demo.status(), 'Synchronisé');
  demo.advance(); assert.equal(demo.status(), 'En ligne');
});
test('Escape closes the mobile menu', () => {
  const injector = Injector.create({ providers: [] });
  try {
    const header = runInInjectionContext(injector, () => new LandingHeader());
    assert.equal(header.mobileOpen(), false);
    header.mobileOpen.set(true); header.closeWithKeyboard(); assert.equal(header.mobileOpen(), false);
  } finally { injector.destroy(); }
});
