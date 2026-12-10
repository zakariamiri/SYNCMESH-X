import { TestBed } from '@angular/core/testing';
import { AuthService, authErrorMessage, SUPABASE_CLIENT_FACTORY } from './auth.service';
import { Session } from '@supabase/supabase-js';

describe('Supabase authentication', () => {
  let service: AuthService;
  let auth: jasmine.SpyObj<any>;
  let fetchSpy: jasmine.Spy;
  let factory: jasmine.Spy;
  let listener: (event: string, session: Session | null) => void;
  const session = { user: { id: 'member-1', email: 'member@example.com' } } as Session;

  beforeEach(() => {
    auth = jasmine.createSpyObj('auth', ['getSession', 'onAuthStateChange', 'signInWithPassword', 'signUp', 'signInWithOAuth', 'resetPasswordForEmail', 'updateUser', 'resend', 'signOut']);
    auth.getSession.and.resolveTo({ data: { session: null }, error: null });
    auth.onAuthStateChange.and.callFake((callback: typeof listener) => { listener = callback; return { data: { subscription: { unsubscribe: () => {} } } }; });
    auth.signInWithPassword.and.resolveTo({ data: { session }, error: null });
    auth.signUp.and.resolveTo({ data: { session: null }, error: null });
    auth.signInWithOAuth.and.resolveTo({ data: {}, error: null });
    auth.signOut.and.resolveTo({ error: null });
    factory = jasmine.createSpy('createClient').and.returnValue({ auth });
    fetchSpy = spyOn(window, 'fetch').and.callFake(async (url) => new Response(JSON.stringify(String(url).endsWith('/settings') ? { external: { google: true, github: true } } : { supabaseUrl: 'https://unit.supabase.co', supabasePublishableKey: 'sb_publishable_unit' })));
    TestBed.configureTestingModule({ providers: [{ provide: SUPABASE_CLIENT_FACTORY, useValue: factory }] });
    service = TestBed.inject(AuthService);
  });

  it('initializes once and restores the persisted session', async () => {
    auth.getSession.and.resolveTo({ data: { session }, error: null });
    await Promise.all([service.initialize(), service.initialize()]);
    expect(factory).toHaveBeenCalledTimes(1);
    expect(service.user()?.id).toBe('member-1');
    expect(factory.calls.mostRecent().args[2].auth.flowType).toBe('pkce');
  });
  it('normalizes email without altering the password', async () => {
    await service.initialize(); await service.signIn(' Member@Example.com ', ' secret with spaces ');
    expect(auth.signInWithPassword).toHaveBeenCalledWith({ email: 'member@example.com', password: ' secret with spaces ' });
    expect(service.user()?.id).toBe('member-1');
  });
  it('does not treat an unconfirmed signup as an authenticated user', async () => {
    await service.initialize();
    expect(await service.signUp(' New Member ', 'new@example.com', 'Password123')).toBeFalse();
    expect(service.user()).toBeNull();
    expect(auth.signUp.calls.mostRecent().args[0].options.data.full_name).toBe('New Member');
    expect(auth.signUp.calls.mostRecent().args[0].options.emailRedirectTo).toBe(`${location.origin}/auth/callback`);
  });
  it('uses GitHub with profile/email scopes and the local callback', async () => {
    await service.initialize(); await service.signInWithProvider('github');
    expect(auth.signInWithOAuth).toHaveBeenCalledWith({ provider: 'github', options: { redirectTo: `${location.origin}/auth/callback`, scopes: 'read:user user:email' } });
  });
  it('keeps the user on the form when a social provider is disabled', async () => {
    await service.initialize();
    fetchSpy.and.resolveTo(new Response(JSON.stringify({ external: { google: false } })));
    await expectAsync(service.signInWithProvider('google')).toBeRejectedWith({ code: 'provider_disabled' });
    expect(auth.signInWithOAuth).not.toHaveBeenCalled();
  });
  it('updates session state when signing out from another tab', async () => {
    await service.initialize(); listener('SIGNED_IN', session); expect(service.user()).not.toBeNull();
    listener('SIGNED_OUT', null); expect(service.user()).toBeNull();
  });
  it('clears the local session only after successful signout', async () => {
    await service.initialize(); await service.signIn('member@example.com', 'Password123'); await service.signOut();
    expect(service.user()).toBeNull(); expect(auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
  });
  it('rejects password changes without a session', async () => {
    await service.initialize(); await expectAsync(service.updatePassword('Password123')).toBeRejectedWith({ code: 'session_missing' });
    expect(auth.updateUser).not.toHaveBeenCalled();
  });
  it('refuses a secret key in browser configuration', async () => {
    fetchSpy.and.resolveTo(new Response(JSON.stringify({ supabaseUrl: 'https://unit.supabase.co', supabasePublishableKey: 'sb_secret_never-use-in-a-browser' })));
    await service.initialize(); expect(factory).not.toHaveBeenCalled(); expect(service.configured()).toBeFalse();
  });
  it('does not display raw server error details', () => {
    expect(authErrorMessage({ message: 'secret database details' })).not.toContain('secret');
    expect(authErrorMessage({ code: 'invalid_credentials' })).toContain('incorrect');
  });
});
