import '@angular/compiler';
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { Injector, NgZone } from '@angular/core';
import { AuthService, authErrorMessage, SUPABASE_CLIENT_FACTORY } from '../src/app/core/auth/auth.service';

function fixture(external: Record<string, boolean>, oauthError: unknown = null) {
  const previousFetch = globalThis.fetch;
  const previousLocation = Object.getOwnPropertyDescriptor(globalThis, 'location');
  const calls: any[] = [];
  let initialized = 0;
  const auth = {
    getSession: async () => ({ data: { session: null }, error: null }),
    onAuthStateChange: () => {},
    signInWithOAuth: async (options: unknown) => { calls.push(options); return { error: oauthError }; }
  };
  globalThis.fetch = async (url: any) => new Response(JSON.stringify(String(url).endsWith('/settings')
    ? { external } : { supabaseUrl: 'https://unit.supabase.co', supabasePublishableKey: 'sb_publishable_unit' }));
  Object.defineProperty(globalThis, 'location', { configurable: true, value: { origin: 'http://localhost:4200' } });
  const injector = Injector.create({ providers: [AuthService,
    { provide: NgZone, useValue: { run: (fn: () => void) => fn() } },
    { provide: SUPABASE_CLIENT_FACTORY, useValue: () => { initialized++; return { auth }; } }
  ] });
  return { service: injector.get(AuthService), calls, initialized: () => initialized, destroy: () => {
    injector.destroy(); globalThis.fetch = previousFetch;
    if (previousLocation) Object.defineProperty(globalThis, 'location', previousLocation);
    else Reflect.deleteProperty(globalThis, 'location');
  } };
}

test('GitHub initializes auth and requests only profile/email with the Angular callback', async () => {
  const f = fixture({ github: true });
  try {
    await f.service.signInWithProvider('github');
    assert.equal(f.initialized(), 1);
    assert.deepEqual(f.calls, [{ provider: 'github', options: { redirectTo: 'http://localhost:4200/auth/callback', scopes: 'read:user user:email' } }]);
  } finally { f.destroy(); }
});
test('Google keeps its account chooser and callback', async () => {
  const f = fixture({ google: true });
  try {
    await f.service.signInWithProvider('google');
    assert.deepEqual(f.calls, [{ provider: 'google', options: { redirectTo: 'http://localhost:4200/auth/callback', queryParams: { prompt: 'select_account' } } }]);
  } finally { f.destroy(); }
});
for (const provider of ['github', 'google'] as const) {
  test(`Disabled ${provider} stays on the form without starting OAuth`, async () => {
    const f = fixture({ [provider]: false });
    try {
      await assert.rejects(f.service.signInWithProvider(provider), (error: any) => error.code === 'provider_disabled');
      assert.equal(f.calls.length, 0);
      assert.match(authErrorMessage({ code: 'provider_disabled' }, provider), new RegExp(provider === 'github' ? 'GitHub' : 'Google'));
    } finally { f.destroy(); }
  });
}
test('OAuth errors propagate to the form with the correct provider name', async () => {
  const error = { code: 'validation_failed', message: 'Unsupported provider: missing OAuth secret' };
  const f = fixture({ github: true }, error);
  try {
    await assert.rejects(f.service.signInWithProvider('github'), (actual) => actual === error);
    assert.match(authErrorMessage(error, 'github'), /Client Secret GitHub manque/);
    assert.equal(authErrorMessage({ code: 'validation_failed', message: 'private backend details' }, 'github'), 'Vérifiez les informations saisies et réessayez.');
  } finally { f.destroy(); }
});
