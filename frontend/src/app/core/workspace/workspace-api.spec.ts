import { TestBed } from '@angular/core/testing';
import { AuthService } from '../auth/auth.service';
import { WorkspaceApi } from './workspace-api';

describe('Workspace API integration', () => {
  let api: WorkspaceApi;
  let fetchSpy: jasmine.Spy;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [{ provide: AuthService, useValue: { accessToken: async () => 'test-session-token', apiBaseUrl: () => '', user: () => ({ id: 'member-1' }) } }] });
    fetchSpy = spyOn(window, 'fetch');
    api = TestBed.inject(WorkspaceApi);
  });
  it('sends the session Bearer to the backend without passing a client-supplied identity', async () => {
    fetchSpy.and.resolveTo(new Response(JSON.stringify({ id: 'member-1', displayName: 'Member' })));
    const profile = await api.syncProfile();
    expect(profile.id).toBe('member-1');
    expect(fetchSpy.calls.mostRecent().args[0]).toBe('/api/workspace/me');
    expect(fetchSpy.calls.mostRecent().args[1].headers.Authorization).toBe('Bearer test-session-token');
    expect(fetchSpy.calls.mostRecent().args[1].body).toBeUndefined();
  });
  it('does not report synchronization as successful when the backend is unavailable', async () => {
    fetchSpy.and.resolveTo(new Response('Internal details', { status: 503 }));
    await expectAsync(api.syncProfile()).toBeRejectedWithError('Votre profil est momentanément indisponible. Réessayez dans un instant.');
  });
  it('refuses a profile belonging to another identity', async () => {
    fetchSpy.and.resolveTo(new Response(JSON.stringify({ id: 'another-member' })));
    await expectAsync(api.syncProfile()).toBeRejectedWithError('Votre profil n’a pas pu être vérifié.');
  });
});
