import '@angular/compiler';
import { FormBuilder } from '@angular/forms';
import { ProjectEditor } from '../src/app/features/projects/components/project-editor';
import { DocumentDrafts } from '../src/app/core/documents/document-drafts';
import { MeetingsPage } from '../src/app/features/meetings/meetings-page';
import { MeetingDetailsPage } from '../src/app/features/meetings/meeting-details/meeting-details-page';
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { Injector, runInInjectionContext, signal } from '@angular/core';
import { Router } from '@angular/router';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { BehaviorSubject, firstValueFrom, of, Subject, throwError } from 'rxjs';
import { convertToParamMap } from '@angular/router';
import { projectMembersGuard } from '../src/app/features/projects/services/project-members.guard';
import { ProjectContextStore } from '../src/app/features/projects/services/project-context.store';
import { WorkspaceStore } from '../src/app/features/workspaces/services/workspace.store';
import { WorkspaceNavigation, ProjectBreadcrumb } from '../src/app/features/workspaces/services/workspace-navigation';
import { WORKSPACE_NAVIGATION } from '../src/app/features/workspaces/models/workspace-navigation';
import { PROJECT_NAVIGATION, projectNavigationFor } from '../src/app/features/projects/models/project-navigation';
import { projectRoutes } from '../src/app/features/projects/project.routes';
import { workspaceRoutes } from '../src/app/features/workspaces/workspace.routes';
import { ProjectService, ProjectApiError } from '../src/app/features/projects/services/project.service';
import { Project } from '../src/app/features/projects/models/project.model';
import { projectContext } from '../src/app/features/projects/services/project-route';
import { AuthService } from '../src/app/core/auth/auth.service';
import { WorkspaceService, WorkspaceApiError } from '../src/app/features/workspaces/services/workspace.service';
import { canManage, initials, Workspace, WorkspaceInput } from '../src/app/features/workspaces/models/workspace.model';
import { authGuard, guestGuard } from '../src/app/core/auth/auth.guards';
import { workspaceContextGuard } from '../src/app/core/workspace/workspace-context.guard';
import { filterWorkspaces, WorkspaceFilters } from '../src/app/features/workspaces/services/workspace-filters';
import { WorkspaceRecents } from '../src/app/features/workspaces/services/workspace-recents';

test('recent workspaces retain visit order, deduplicate and isolate account histories', () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const data = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => data.set(key, value) } });
  try {
    const user = signal<{ id: string } | null>({ id: 'account-a' });
    const create = () => Injector.create({ providers: [WorkspaceRecents, { provide: AuthService, useValue: { user } }] }).get(WorkspaceRecents);
    const history = create();
    const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
    for (let n = 1; n <= 7; n++) history.record(id(n));
    assert.deepEqual(history.ids(), [7, 6, 5, 4, 3, 2].map(id));
    history.record(id(4));
    assert.deepEqual(history.ids(), [4, 7, 6, 5, 3, 2].map(id));
    assert.deepEqual(create().ids(), history.ids());
    user.set({ id: 'account-b' });
    assert.deepEqual(history.ids(), []);
    history.record(id(1));
    user.set({ id: 'account-a' });
    assert.deepEqual(history.ids(), [4, 7, 6, 5, 3, 2].map(id));
    user.set(null);
    assert.deepEqual(history.ids(), []);
  } finally { if (previous) Object.defineProperty(globalThis, 'localStorage', previous); else Reflect.deleteProperty(globalThis, 'localStorage'); }
});

test('unavailable browser storage does not break recent navigation', () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: () => { throw new Error('Storage blocked'); }, setItem: () => { throw new Error('Storage blocked'); } } });
  try {
    const history = Injector.create({ providers: [WorkspaceRecents, { provide: AuthService, useValue: { user: () => ({ id: 'account-a' }) } }] }).get(WorkspaceRecents);
    assert.deepEqual(history.ids(), []);
    history.record('invalid-route');
    assert.deepEqual(history.ids(), []);
    const id = '00000000-0000-4000-8000-000000000001';
    assert.doesNotThrow(() => history.record(id));
    assert.deepEqual(history.ids(), [id]);
  } finally { if (previous) Object.defineProperty(globalThis, 'localStorage', previous); else Reflect.deleteProperty(globalThis, 'localStorage'); }
});

const collectionFilters: WorkspaceFilters = { search: '', archived: false, role: '', createdFrom: '', createdTo: '', sort: 'recent' };
function sampleWorkspace(id: string, name: string, day: number, role: Workspace['role'] = 'OWNER', archived = false): Workspace {
  return { id, name, role, archived, createdAt: new Date(2026, 11, day, 12).toISOString(), updatedAt: new Date(2026, 11, 20 - day, 12).toISOString() } as Workspace;
}
test('workspace filters combine accent-insensitive names, roles and archive status', () => {
  const spaces = [sampleWorkspace('a', 'Équipe Design', 5), sampleWorkspace('b', 'Équipe Produit', 6, 'MEMBER'), sampleWorkspace('c', 'Équipe Archive', 7, 'OWNER', true)];
  assert.deepEqual(filterWorkspaces(spaces, { ...collectionFilters, search: ' equipe ', role: 'OWNER' }).map(w => w.id), ['a']);
  assert.deepEqual(filterWorkspaces(spaces, { ...collectionFilters, archived: true }).map(w => w.id), ['c']);
});
test('creation-date filters include both boundary days and reject reversed ranges', () => {
  const spaces = [sampleWorkspace('a', 'Avant', 4), sampleWorkspace('b', 'Début', 5), sampleWorkspace('c', 'Fin', 7), sampleWorkspace('d', 'Après', 8)];
  assert.deepEqual(filterWorkspaces(spaces, { ...collectionFilters, createdFrom: '2026-12-05', createdTo: '2026-12-07', sort: 'oldest' }).map(w => w.id), ['b', 'c']);
  assert.equal(filterWorkspaces(spaces, { ...collectionFilters, createdFrom: '2026-12-07', createdTo: '2026-12-05' }).length, 0);
});
test('workspace sorting distinguishes creation and update dates without changing the source list', () => {
  const spaces = [sampleWorkspace('a', 'Zulu', 5), sampleWorkspace('b', 'Alpha', 7)];
  const ids = (sort: string) => filterWorkspaces(spaces, { ...collectionFilters, sort }).map(w => w.id);
  assert.deepEqual(ids('recent'), ['a', 'b']);
  assert.deepEqual(ids('created'), ['b', 'a']);
  assert.deepEqual(ids('oldest'), ['a', 'b']);
  assert.deepEqual(ids('name'), ['b', 'a']);
  assert.deepEqual(ids('name-desc'), ['a', 'b']);
  assert.deepEqual(spaces.map(w => w.id), ['a', 'b']);
});

function client(response: unknown = [], error?: unknown, tokenError?: unknown) {
  const requests: { method: string; url: string; options: any }[] = [];
  const injector = Injector.create({ providers: [WorkspaceService,
    { provide: AuthService, useValue: { accessToken: async () => { if (tokenError) throw tokenError; return 'verified-test-token'; }, apiBaseUrl: () => 'https://gateway.example.test' } },
    { provide: HttpClient, useValue: { request: (method: string, url: string, options: any) => { requests.push({ method, url, options }); return error ? throwError(() => error) : of(response); } } }
  ] });
  return { api: injector.get(WorkspaceService), requests };
}
test('workspace requests use the gateway and the current Bearer token', async () => {
  const { api, requests } = client([]);
  assert.deepEqual(await firstValueFrom(api.list()), []);
  assert.equal(requests[0].url, 'https://gateway.example.test/api/workspaces');
  assert.equal(requests[0].options.headers.Authorization, 'Bearer verified-test-token');
  assert.equal(requests[0].method, 'GET');
});
test('edits retain the server version and use PUT', async () => {
  const { api, requests } = client({ id: 'space-a' });
  const input: WorkspaceInput = { name: 'Studio', description: 'Équipe', color: 'blue', icon: 'initials', version: 4 };
  await firstValueFrom(api.update('space-a', input));
  assert.equal(requests[0].method, 'PUT');
  assert.equal(requests[0].url, 'https://gateway.example.test/api/workspaces/space-a');
  assert.equal(requests[0].options.body.version, 4);
});
test('invitations and role changes use the implemented endpoints', async () => {
  const { api, requests } = client({});
  await firstValueFrom(api.invite('space-a', 'member@example.test', 'VIEWER'));
  await firstValueFrom(api.role('space-a', 'user-b', 'MEMBER'));
  assert.deepEqual(requests[0].options.body, { email: 'member@example.test', role: 'VIEWER' });
  assert.equal(requests[1].method, 'PATCH');
  assert.equal(requests[1].url, 'https://gateway.example.test/api/workspaces/space-a/members/user-b/role');
});
test('deletion includes the explicit workspace name confirmation', async () => {
  const { api, requests } = client(); await firstValueFrom(api.delete('space-a', 'Studio'));
  assert.equal(requests[0].method, 'DELETE'); assert.deepEqual(requests[0].options.body, { confirmationName: 'Studio' });
});
test('business errors are readable and server internals are never displayed', async () => {
  const forbidden = client(null, new HttpErrorResponse({ status: 403, error: { detail: 'Accès réservé au propriétaire.' } }));
  await assert.rejects(firstValueFrom(forbidden.api.list()), error => error instanceof WorkspaceApiError && error.status === 403 && error.message === 'Accès réservé au propriétaire.');
  const failed = client(null, new HttpErrorResponse({ status: 500, error: { detail: 'private SQL connection string' } }));
  await assert.rejects(firstValueFrom(failed.api.list()), error => error instanceof WorkspaceApiError && !error.message.includes('SQL'));
});
test('an expired session never sends an unauthenticated workspace request', async () => {
  const { api, requests } = client(null, undefined, { code: 'session_missing' });
  await assert.rejects(firstValueFrom(api.list()), error => error instanceof WorkspaceApiError && error.status === 401);
  assert.equal(requests.length, 0);
});
test('management controls respect backend roles and archive state', () => {
  const workspace = { archived: false, role: 'OWNER' } as Workspace;
  assert.equal(canManage(workspace), true);
  assert.equal(canManage({ ...workspace, role: 'ADMIN' }), true);
  assert.equal(canManage({ ...workspace, role: 'MEMBER' }), false);
  assert.equal(canManage({ ...workspace, role: 'VIEWER' }), false);
  assert.equal(canManage({ ...workspace, archived: true }), false);
  assert.equal(canManage(null), false);
});
test('authenticated navigation leads to workspaces and guests remain protected', async () => {
  let signedIn = false;
  const injector = Injector.create({ providers: [
    { provide: AuthService, useValue: { initialize: async () => {}, user: () => signedIn ? { id: 'test-member' } : null } },
    { provide: Router, useValue: { createUrlTree: (commands: string[]) => commands } }
  ] });
  const run = (guard: typeof authGuard) => runInInjectionContext(injector, () => guard({} as any, {} as any));
  assert.deepEqual(await run(authGuard), ['/auth/login']);
  signedIn = true;
  assert.equal(await run(authGuard), true);
  assert.deepEqual(await run(guestGuard), ['/workspaces']);
});
test('legacy meeting links retain the selected workspace and OAuth callback parameters', async () => {
  const workspaceId = '11111111-1111-4111-8111-111111111111';
  const userId = '22222222-2222-4222-8222-222222222222';
  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: { getItem: (key: string) => { assert.equal(key, `meshx-active-workspace:${userId}`); return workspaceId; } } });
  try {
    const injector = Injector.create({ providers: [
      { provide: AuthService, useValue: { initialize: async () => {}, user: () => ({ id: userId }) } },
      { provide: Router, useValue: { createUrlTree: (commands: string[], options: unknown) => ({ commands, options }) } }
    ] });
    const route = { url: [{ path: 'meetings' }, { path: 'meeting-a' }], queryParams: { google: 'connected' }, fragment: 'notes' };
    const result = await runInInjectionContext(injector, () => workspaceContextGuard(route as any, {} as any));
    assert.deepEqual(result, { commands: ['/workspaces', workspaceId, 'meetings', 'meeting-a'], options: { queryParams: { google: 'connected' }, fragment: 'notes' } });
  } finally { if (previousStorage) Object.defineProperty(globalThis, 'sessionStorage', previousStorage); else Reflect.deleteProperty(globalThis, 'sessionStorage'); }
});
test('module links request workspace selection when no context is available', async () => {
  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: { getItem: () => null } });
  try {
    const injector = Injector.create({ providers: [
      { provide: AuthService, useValue: { initialize: async () => {}, user: () => ({ id: 'member' }) } },
      { provide: Router, useValue: { createUrlTree: (commands: string[]) => commands } }
    ] });
    assert.deepEqual(await runInInjectionContext(injector, () => workspaceContextGuard({} as any, {} as any)), ['/workspaces']);
  } finally { if (previousStorage) Object.defineProperty(globalThis, 'sessionStorage', previousStorage); else Reflect.deleteProperty(globalThis, 'sessionStorage'); }
});

function projectClient(response: unknown = {}, failure?: HttpErrorResponse) {
 const requests: {method: string; url: string; options: any}[] = [];
 const injector = Injector.create({providers: [ProjectService,
  {provide: AuthService, useValue: {accessToken: async () => 'project-bearer', apiBaseUrl: () => 'https://gateway.example.test'}},
  {provide: HttpClient, useValue: {request: (method: string, url: string, options: any) => {requests.push({method,url,options});return failure ? throwError(() => failure) : of(response);}}}
 ]});return {api: injector.get(ProjectService),requests};
}
test('project requests remain scoped to the workspace and carry server pagination and the current JWT', async () => {
 const {api,requests}=projectClient();await firstValueFrom(api.list('workspace-a',{search:'Mesh',status:'ARCHIVED',page:2,size:12,sort:'name,asc'}));await firstValueFrom(api.list('workspace-b'));
 assert.equal(requests[0].url,'https://gateway.example.test/api/workspaces/workspace-a/projects');
 assert.equal(requests[1].url,'https://gateway.example.test/api/workspaces/workspace-b/projects');
 assert.equal(requests[0].options.headers.Authorization,'Bearer project-bearer');
 assert.equal(requests[0].options.params.get('status'),'ARCHIVED');assert.equal(requests[0].options.params.get('page'),'2');assert.equal(requests[0].options.params.get('search'),'Mesh');
});
test('project edits, archive and restore always include the last server version', async () => {
 const {api,requests}=projectClient();const project={id:'p-a',workspaceId:'w-a',version:7} as Project;
 await firstValueFrom(api.update(project,{name:'Updated',description:''}));await firstValueFrom(api.archive(project,true));await firstValueFrom(api.archive(project,false));
 assert.equal(requests[0].method,'PATCH');assert.equal(requests[0].options.body.version,7);assert.equal(requests[1].url.endsWith('/projects/p-a/archive'),true);assert.deepEqual(requests[2].options.body,{version:7});assert.equal(requests[2].url.endsWith('/restore'),true);
});
test('project creation sends only the editable fields in the selected workspace', async () => {
 const {api,requests}=projectClient();await firstValueFrom(api.create('workspace-a',{name:'Mesh X',description:'Project'}));assert.equal(requests[0].method,'POST');assert.deepEqual(requests[0].options.body,{name:'Mesh X',description:'Project'});
});
test('project conflicts are readable and server internals are hidden', async () => {
 const conflict=projectClient({},new HttpErrorResponse({status:409,error:{detail:'Actualisez le projet.'}}));await assert.rejects(firstValueFrom(conflict.api.get('w','p')),e=>e instanceof ProjectApiError&&e.status===409&&e.message==='Actualisez le projet.');
 const unavailable=projectClient({},new HttpErrorResponse({status:503,error:{detail:'private SQL password'}}));await assert.rejects(firstValueFrom(unavailable.api.list('w')),e=>e instanceof ProjectApiError&&!e.message.includes('password'));
});
test('project route context updates when the workspace changes without recreating the route', () => {
 const workspace=new BehaviorSubject(convertToParamMap({workspaceId:'workspace-a'}));const project=new BehaviorSubject(convertToParamMap({projectId:'project-a'}));const snapshots: unknown[]=[];
 const stream=projectContext({pathFromRoot:[{paramMap:workspace},{paramMap:project}]} as any).subscribe(value=>snapshots.push(value));workspace.next(convertToParamMap({workspaceId:'workspace-b'}));
 assert.deepEqual(snapshots,[{workspaceId:'workspace-a',projectId:'project-a'},{workspaceId:'workspace-b',projectId:'project-a'}]);stream.unsubscribe();
});

function projectLayoutContext() {
 const user = signal<{id: string} | null>({id: 'account-a'});
 const workspace = signal({id: 'workspace-a', role: 'OWNER', archived: false});
 const requests: {workspaceId: string; projectId: string; response: Subject<Project>}[] = [];
 const injector = Injector.create({providers: [ProjectContextStore,
  {provide: WorkspaceStore, useValue: {auth: {user}, current: workspace}},
  {provide: ProjectService, useValue: {get: (workspaceId: string, projectId: string) => { const response = new Subject<Project>(); requests.push({workspaceId, projectId, response}); return response; }}}
 ]});
 return {context: injector.get(ProjectContextStore), requests, user, workspace, destroy: () => injector.destroy()};
}
test('project layout never displays a late response from another project', () => {
 const fixture = projectLayoutContext();
 try {
  fixture.context.open('workspace-a', 'project-a');
  fixture.context.open('workspace-a', 'project-b');
  fixture.requests[0].response.next({id:'project-a', workspaceId:'workspace-a', name:'Old project'} as Project);
  assert.equal(fixture.context.project(),null);
  fixture.requests[1].response.next({id:'project-b', workspaceId:'workspace-a', name:'Current project', canManage:true} as Project);
  assert.equal(fixture.context.project()?.name,'Current project');assert.equal(fixture.context.canManage(),true);
  assert.deepEqual(fixture.context.scope(),{workspaceId:'workspace-a',projectId:'project-b'});
  fixture.user.set({id:'account-b'});assert.equal(fixture.context.project(),null);assert.equal(fixture.context.scope(),null);assert.equal(fixture.context.canManage(),false);
 } finally {fixture.destroy();}
});
test('project layout rejects a mismatched workspace and refreshes shared metadata after editing', () => {
 const fixture = projectLayoutContext();
 try {
  fixture.context.open('workspace-a','project-a');fixture.requests[0].response.next({id:'project-a',workspaceId:'workspace-b'} as Project);
  assert.equal(fixture.context.project(),null);assert.ok(fixture.context.error());
  fixture.context.reload();const project={id:'project-a',workspaceId:'workspace-a',name:'Initial',status:'ACTIVE',canManage:true,version:0} as Project;
  fixture.requests[1].response.next(project);fixture.context.editing.set(true);fixture.context.saved({...project,name:'Updated',version:1});
  assert.equal(fixture.context.project()?.name,'Updated');assert.equal(fixture.context.project()?.version,1);assert.equal(fixture.context.editing(),false);
  fixture.context.saved({...project,id:'project-b',name:'Wrong'});assert.equal(fixture.context.project()?.name,'Updated');
 } finally {fixture.destroy();}
});
test('every project section is nested under a common project layout and future modules are placeholders', async () => {
 const layout = projectRoutes[0].children?.find(route=>route.path===':projectId');assert.ok(layout?.children);
 assert.equal((await layout.loadComponent!() as any).name,'ProjectLayoutComponent');
 for(const section of PROJECT_NAVIGATION) {
  const route=layout.children.find(route=>route.path===section.path);assert.ok(route,section.path);
  if(section.upcoming) {assert.equal(route.data?.['module'],section.path);assert.equal((await route.loadComponent!() as any).name,'ProjectComingSoon');}
 }
 assert.equal((await layout.children.find(route=>route.path==='settings')!.loadComponent!() as any).name,'ProjectSettings');
});
test('opening a workspace lands on projects and preserves the separate workspace overview', () => {
 const workspace=workspaceRoutes[0].children?.find(route=>route.path===':workspaceId');assert.ok(workspace?.children);
 assert.equal(workspace.children.find(route=>route.path===''&&route.pathMatch==='full')?.redirectTo,'projects');
 assert.ok(workspace.children.some(route=>route.path==='overview'));
});

test('workspace navigation contains only workspace management while modules belong to the project', () => {
 assert.deepEqual(WORKSPACE_NAVIGATION.map(item=>item.path),['overview','projects','members','settings']);
 assert.equal(WORKSPACE_NAVIGATION.find(item=>item.path==='settings')?.label,'Paramètres de l’espace');
 assert.equal(PROJECT_NAVIGATION.find(item=>item.path==='settings')?.label,'Paramètres du projet');
 for(const module of ['kanban','documents','files','meetings'])assert.ok(PROJECT_NAVIGATION.some(item=>item.path===module));
});
test('unscoped document and meeting URLs require project selection', () => {
 const children=workspaceRoutes[0].children?.find(route=>route.path===':workspaceId')?.children;assert.ok(children);
 for(const path of ['documents','meetings','meetings/:meetingId']){const route=children.find(route=>route.path===path);assert.ok(route);assert.equal(route.redirectTo,'projects');assert.equal(route.loadComponent,undefined);}
});

test('the single breadcrumb follows project metadata and old layouts cannot clear a new project', () => {
 const navigation=new WorkspaceNavigation();
 const first=signal<ProjectBreadcrumb|null>({workspaceId:'w-a',projectId:'p-a',name:'Initial',canManage:true});
 const second=signal<ProjectBreadcrumb|null>({workspaceId:'w-b',projectId:'p-b',name:'Other',canManage:false});
 const closeFirst=navigation.connect(first);assert.equal(navigation.project()?.name,'Initial');
 first.set({workspaceId:'w-a',projectId:'p-a',name:'Updated',canManage:true});assert.equal(navigation.project()?.name,'Updated');
 const closeSecond=navigation.connect(second);closeFirst();assert.equal(navigation.project()?.projectId,'p-b');
 closeSecond();assert.equal(navigation.project(),null);
});

test('project sidebar contains all modules but members is reserved for server-verified administrators', () => {
 assert.deepEqual(projectNavigationFor(true).map(item=>item.path),['','kanban','documents','files','meetings','members','settings']);
 assert.deepEqual(projectNavigationFor(false).map(item=>item.path),['','kanban','documents','files','meetings','settings']);
 const layout=projectRoutes[0].children?.find(route=>route.path===':projectId');
 assert.equal(layout?.children?.find(route=>route.path==='members')?.canActivate?.[0],projectMembersGuard);
});
test('direct members URLs recheck project permissions and fail closed for readers and network failures', async () => {
 const route={pathFromRoot:[{paramMap:convertToParamMap({workspaceId:'workspace-a'})},{paramMap:convertToParamMap({projectId:'project-a'})}]} as any;
 let allowed=true;let failed=false;let mismatched=false;
 const injector=Injector.create({providers:[
  {provide: ProjectService,useValue:{get:(workspaceId:string,projectId:string)=>{assert.equal(workspaceId,'workspace-a');assert.equal(projectId,'project-a');return failed?throwError(()=>new Error('Network unavailable')):of({workspaceId:mismatched?'workspace-b':workspaceId,id:projectId,canManage:allowed});}}},
  {provide:Router,useValue:{createUrlTree:(commands:string[])=>commands}}
 ]});
 const run=()=>firstValueFrom(runInInjectionContext(injector,()=>projectMembersGuard(route,{} as any)) as any);
 const overview=['/workspaces','workspace-a','projects','project-a'];
 try {assert.equal(await run(),true);allowed=false;assert.deepEqual(await run(),overview);allowed=true;mismatched=true;assert.deepEqual(await run(),overview);mismatched=false;failed=true;assert.deepEqual(await run(),overview);}finally{injector.destroy();}
});

test('project assignments and removals use the project scope and current version', async () => {
 const {api,requests}=projectClient();const project={id:'project-a',workspaceId:'workspace-a',version:9} as Project;
 await firstValueFrom(api.members('workspace-a','project-a'));await firstValueFrom(api.assignMember(project,'user-a'));await firstValueFrom(api.removeMember(project,'user-a'));
 assert.equal(requests[0].method,'GET');assert.equal(requests[0].url,'https://gateway.example.test/api/workspaces/workspace-a/projects/project-a/members');
 assert.equal(requests[1].method,'POST');assert.deepEqual(requests[1].options.body,{userId:'user-a',version:9});
 assert.equal(requests[2].method,'DELETE');assert.equal(requests[2].url.endsWith('/projects/project-a/members/user-a'),true);assert.deepEqual(requests[2].options.body,{version:9});
});
test('members opens the actual project assignment screen rather than a future module', async () => {
 const layout=projectRoutes[0].children?.find(route=>route.path===':projectId');
 const route=layout?.children?.find(route=>route.path==='members');assert.ok(route);
 assert.equal((await route.loadComponent!() as any).name,'ProjectMembers');assert.equal(route.canActivate?.[0],projectMembersGuard);
 assert.equal(PROJECT_NAVIGATION.find(section=>section.path==='members')?.upcoming,false);
});
test('assignment responses synchronize versions only within the current project and account', () => {
 const fixture=projectLayoutContext();try {
  fixture.context.open('workspace-a','project-a');const project={id:'project-a',workspaceId:'workspace-a',version:0} as Project;fixture.requests[0].response.next(project);
  assert.equal(fixture.context.updateProject({...project,version:1}),true);assert.equal(fixture.context.project()?.version,1);
  assert.equal(fixture.context.updateProject({...project,id:'project-b',version:3}),false);
  fixture.user.set({id:'account-b'});assert.equal(fixture.context.updateProject({...project,version:4}),false);assert.equal(fixture.context.project(),null);
 }finally{fixture.destroy();}
});

test('project modules open existing colleague pages inside the shared project layout', async () => {
 const children=projectRoutes[0].children?.find(route=>route.path===':projectId')?.children;assert.ok(children);
 for(const [path,name] of [['documents','DocumentsPage'],['meetings','MeetingsPage'],['meetings/:meetingId','MeetingDetailsPage']]) {
  const route=children.find(item=>item.path===path);assert.ok(route);assert.equal((await route.loadComponent!() as any).name,name);
 }
});
test('document drafts remain separate by account, workspace and project without deleting legacy drafts', () => {
 const previous=Object.getOwnPropertyDescriptor(globalThis,'localStorage');const data=new Map<string,string>();
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:(key:string)=>data.get(key)??null,setItem:(key:string,value:string)=>data.set(key,value)}});
 try {const storage=new DocumentDrafts();const a={workspaceId:'w-a',projectId:'p-a'},b={workspaceId:'w-a',projectId:'p-b'},c={workspaceId:'w-b',projectId:'p-a'};
  const draft={id:'draft-a',title:'Projet A',content:'Texte'};
  storage.save('user-a',{...draft,title:'Legacy'});storage.save('user-a',draft,a);
  assert.equal(storage.read('user-a',a)[0].title,'Projet A');assert.deepEqual(storage.read('user-a',b),[]);assert.deepEqual(storage.read('user-a',c),[]);assert.deepEqual(storage.read('user-b',a),[]);assert.equal(storage.read('user-a')[0].title,'Legacy');
 }finally{if(previous)Object.defineProperty(globalThis,'localStorage',previous);else Reflect.deleteProperty(globalThis,'localStorage');}
});
test('meetings list shows only the selected project when the existing API returns several projects', async () => {
 const page=Object.create(MeetingsPage.prototype) as any;
 Object.assign(page,{scope:{workspaceId:'w-a',projectId:'p-a'},loadingMeetings:signal(false),error:signal(''),meetings:signal([]),api:async()=>[{id:'m-a',projectId:'p-a'},{id:'m-b',projectId:'p-b'}]});
 await page.getAllMeetings();assert.deepEqual(page.meetings(),[{id:'m-a',projectId:'p-a'}]);assert.equal(page.loadingMeetings(),false);
});
test('meeting details from another project are rejected before loading participants', async () => {
 const page=Object.create(MeetingDetailsPage.prototype) as any;let participantsRequested=false;
 Object.assign(page,{scope:{workspaceId:'w-a',projectId:'p-a'},route:{snapshot:{paramMap:convertToParamMap({meetingId:'m-b'})}},loading:signal(false),error:signal(''),meeting:signal(null),api:async()=>({id:'m-b',projectId:'p-b'}),loadParticipants:async()=>{participantsRequested=true;}});
 await page.loadMeeting();assert.equal(page.meeting(),null);assert.equal(participantsRequested,false);assert.ok(page.error().includes('projet sélectionné'));
});
test('Google callback returns to the project that initiated the existing meeting connection', async () => {
 const previous=Object.getOwnPropertyDescriptor(globalThis,'sessionStorage');const workspaceId='11111111-1111-4111-8111-111111111111',projectId='22222222-2222-4222-8222-222222222222';let consumed=false;
 Object.defineProperty(globalThis,'sessionStorage',{configurable:true,value:{getItem:(key:string)=>key==='meshx-meeting-return:user-a'?JSON.stringify({workspaceId,projectId}):null,removeItem:()=>{consumed=true;}}});
 const injector=Injector.create({providers:[{provide:AuthService,useValue:{initialize:async()=>{},user:()=>({id:'user-a'})}},{provide:Router,useValue:{createUrlTree:(commands:string[],options:unknown)=>({commands,options})}}]});
 try {const result=await runInInjectionContext(injector,()=>workspaceContextGuard({url:[{path:'meetings'}],queryParams:{google:'connected'}} as any,{} as any));assert.deepEqual(result,{commands:['/workspaces',workspaceId,'projects',projectId,'meetings'],options:{queryParams:{google:'connected'}}});assert.equal(consumed,true);}
 finally{injector.destroy();if(previous)Object.defineProperty(globalThis,'sessionStorage',previous);else Reflect.deleteProperty(globalThis,'sessionStorage');}
});

test('manual project progress is sent with the server version and supports clearing', async () => {
 const {api,requests}=projectClient();const project={id:'p-a',workspaceId:'w-a',version:3,progress:20} as Project;
 await firstValueFrom(api.update(project,{name:'Projet',description:'',progress:72}));
 assert.deepEqual(requests[0].options.body,{name:'Projet',description:'',progress:72,version:3});
 await firstValueFrom(api.update(project,{name:'Projet',description:'',progress:null,clearProgress:true}));
 assert.equal(requests[1].options.body.clearProgress,true);assert.equal(requests[1].options.body.progress,null);assert.equal(requests[1].options.body.version,3);
});
test('project editor accepts optional integer progress from zero to one hundred', () => {
 const injector=Injector.create({providers:[ProjectEditor,{provide:FormBuilder,useValue:new FormBuilder()},{provide:ProjectService,useValue:{}}]});
 try {const control=injector.get(ProjectEditor).form.controls.progress;
  for(const value of [null,0,72,100]){control.setValue(value);assert.equal(control.valid,true,String(value));}
  for(const value of [-1,101,12.5]){control.setValue(value);assert.equal(control.valid,false,String(value));}
 }finally{injector.destroy();}
});

function teamListClient(page: any, replies: Record<string, any>) {
 const requests: string[]=[];
 const injector=Injector.create({providers:[ProjectService,{provide:AuthService,useValue:{accessToken:async()=> 'team-bearer',apiBaseUrl:()=> 'https://gateway.example.test'}},{provide:HttpClient,useValue:{request:(_method:string,url:string)=>{
  requests.push(url);if(!url.endsWith('/members'))return of(page);
  const id=url.split('/').at(-2)!;const reply=replies[id];return reply instanceof Error || reply instanceof HttpErrorResponse ? throwError(()=>reply) : of(reply);
 }}}]});return {api:injector.get(ProjectService),requests,destroy:()=>injector.destroy()};
}
test('older project pages load actual assigned profiles and produce ZZ and ZM initials', async () => {
 const project={id:'p-a',workspaceId:'w-a'};const fixture=teamListClient({content:[project],canManage:true},{'p-a':{project,people:[{userId:'zz',displayName:'Zineb Zahra',assigned:true},{userId:'zm',displayName:'Zakaria Miri',assigned:true},{userId:'other',displayName:'Autre personne',assigned:false}]}});
 try {const page=await firstValueFrom(fixture.api.list('w-a'));assert.equal(page.teams['p-a'].totalMembers,2);assert.deepEqual(page.teams['p-a'].members.map(person=>initials(person.displayName)),['ZM','ZZ']);assert.equal(fixture.requests.length,2);}
 finally{fixture.destroy();}
});
test('current project pages reuse the batched team preview without per-card requests', async () => {
 const fixture=teamListClient({content:[{id:'p-a',workspaceId:'w-a'}],canManage:true,teams:{'p-a':{totalMembers:0,members:[]}}},{});
 try {const page=await firstValueFrom(fixture.api.list('w-a'));assert.equal(page.teams['p-a'].totalMembers,0);assert.equal(fixture.requests.length,1);}finally{fixture.destroy();}
});
test('profile compatibility never requests the administrator directory for a reader', async () => {
 const fixture=teamListClient({content:[{id:'p-a',workspaceId:'w-a'}],canManage:false},{});
 try {await firstValueFrom(fixture.api.list('w-a'));assert.equal(fixture.requests.length,1);}finally{fixture.destroy();}
});
test('failed or mismatched profile replies never populate a project with other people', async () => {
 const fixture=teamListClient({content:[{id:'p-a',workspaceId:'w-a'},{id:'p-b',workspaceId:'w-a'}],canManage:true},{'p-a':{project:{id:'p-a',workspaceId:'w-b'},people:[{userId:'private',displayName:'Autre espace',assigned:true}]},'p-b':new HttpErrorResponse({status:403})});
 try {const page=await firstValueFrom(fixture.api.list('w-a'));assert.deepEqual(page.teams,{});}finally{fixture.destroy();}
});
