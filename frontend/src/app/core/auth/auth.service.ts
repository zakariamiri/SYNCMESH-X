import { computed, inject, Injectable, InjectionToken, NgZone, signal } from '@angular/core';
import { createClient, Session, SupabaseClient } from '@supabase/supabase-js';

export type SocialProvider = 'google' | 'facebook' | 'x';
export const SUPABASE_CLIENT_FACTORY = new InjectionToken('SUPABASE_CLIENT_FACTORY', { providedIn: 'root', factory: () => createClient });

export function authErrorMessage(error: unknown): string {
  const code = (error as { code?: string })?.code;
  const messages: Record<string, string> = {
    invalid_credentials: 'L’adresse email ou le mot de passe est incorrect.',
    email_not_confirmed: 'Confirmez votre adresse email avant de vous connecter.',
    user_already_exists: 'Un compte utilise déjà cette adresse. Essayez de vous connecter.',
    email_exists: 'Un compte utilise déjà cette adresse. Essayez de vous connecter.',
    weak_password: 'Choisissez un mot de passe plus robuste.',
    over_email_send_rate_limit: 'Trop de demandes ont été envoyées. Patientez quelques minutes.',
    over_request_rate_limit: 'Trop de tentatives. Patientez quelques minutes avant de réessayer.',
    provider_disabled: 'Ce mode de connexion n’est pas encore activé. Utilisez votre adresse email.',
    validation_failed: 'Vérifiez les informations saisies et réessayez.',
    same_password: 'Choisissez un mot de passe différent du précédent.',
    otp_expired: 'Ce lien a expiré. Demandez un nouveau lien de connexion.',
    configuration_missing: 'Le service de connexion n’est pas configuré. Contactez l’administrateur de votre espace.',
    session_missing: 'Ce lien n’est plus valide. Demandez un nouveau lien de réinitialisation.'
  };
  if (code && messages[code]) return messages[code];
  if (error instanceof TypeError || (error as { name?: string })?.name === 'AuthRetryableFetchError') return 'Connexion impossible. Vérifiez votre connexion internet et réessayez.';
  return 'La connexion n’a pas abouti. Réessayez dans un instant.';
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly zone = inject(NgZone);
  private readonly clientFactory = inject(SUPABASE_CLIENT_FACTORY);
  private client: SupabaseClient | null = null;
  private serviceUrl = '';
  private publicKey = '';
  private initialization?: Promise<void>;
  private readonly currentSession = signal<Session | null>(null);
  readonly user = computed(() => this.currentSession()?.user ?? null);
  readonly configured = signal(false);
  readonly apiBaseUrl = signal('');
  readonly startupError = signal<string | null>(null);

  initialize(): Promise<void> { return this.initialization ??= this.load(); }

  private async load(): Promise<void> {
    try {
      const response = await fetch('/app-config.json', { cache: 'no-store', signal: AbortSignal.timeout(8000) });
      if (!response.ok) throw new Error('Configuration unavailable');
      const config = await response.json() as { supabaseUrl?: string; supabasePublishableKey?: string; apiBaseUrl?: string };
      this.apiBaseUrl.set((config.apiBaseUrl || '').replace(/\/$/, ''));
      const url = new URL(config.supabaseUrl || '');
      const key = config.supabasePublishableKey || '';
      if (!key || key.startsWith('sb_secret_') || (url.protocol !== 'https:' && url.hostname !== 'localhost' && url.hostname !== '127.0.0.1')) throw new Error('Invalid public configuration');
      if (key.startsWith('eyJ')) {
        const payload = JSON.parse(atob(key.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
        if (payload.role !== 'anon') throw new Error('Invalid public key');
      }
      this.client = this.clientFactory(config.supabaseUrl!, key, {
        auth: { flowType: 'pkce', autoRefreshToken: true, persistSession: true, detectSessionInUrl: true }
      });
      this.serviceUrl = config.supabaseUrl!.replace(/\/$/, '');
      this.publicKey = key;
      this.configured.set(true);
      const { data, error } = await this.client.auth.getSession();
      if (error) this.startupError.set(authErrorMessage(error));
      this.currentSession.set(data.session);
      this.client.auth.onAuthStateChange((_event, session) => {
        // Avoid awaiting auth methods in this callback: Supabase holds an auth lock.
        this.zone.run(() => this.currentSession.set(session));
      });
    } catch { this.startupError.set('Le service de connexion est momentanément indisponible.'); }
  }

  private auth() {
    if (!this.client) throw { code: 'configuration_missing' };
    return this.client.auth;
  }

  async signIn(email: string, password: string): Promise<void> {
    const { data, error } = await this.auth().signInWithPassword({ email: email.trim().toLowerCase(), password });
    if (error) throw error;
    this.currentSession.set(data.session);
  }

  async signUp(fullName: string, email: string, password: string): Promise<boolean> {
    const { data, error } = await this.auth().signUp({
      email: email.trim().toLowerCase(), password,
      options: { data: { full_name: fullName.trim() }, emailRedirectTo: `${location.origin}/auth/callback` }
    });
    if (error) throw error;
    this.currentSession.set(data.session);
    return !!data.session;
  }

  async signInWithProvider(provider: SocialProvider): Promise<void> {
    const auth = this.auth();
    // Prevent navigating to a raw provider_disabled error page on Supabase.
    const settingsResponse = await fetch(`${this.serviceUrl}/auth/v1/settings`, { headers: { apikey: this.publicKey }, signal: AbortSignal.timeout(8000) });
    if (!settingsResponse.ok) throw new TypeError('Provider settings unavailable');
    const settings = await settingsResponse.json() as { external?: Record<string, boolean> };
    if (settings.external?.[provider] !== true) throw { code: 'provider_disabled' };
    const { error } = await auth.signInWithOAuth({
      provider, options: { redirectTo: `${location.origin}/auth/callback`, ...(provider === 'google' ? { queryParams: { prompt: 'select_account' } } : {}) }
    });
    if (error) throw error;
  }

  async sendPasswordReset(email: string): Promise<void> {
    const { error } = await this.auth().resetPasswordForEmail(email.trim().toLowerCase(), { redirectTo: `${location.origin}/auth/reset-password` });
    if (error) throw error;
  }

  async updatePassword(password: string): Promise<void> {
    if (!this.user()) throw { code: 'session_missing' };
    const { error } = await this.auth().updateUser({ password });
    if (error) throw error;
    await this.signOut();
  }

  async resendConfirmation(email: string): Promise<void> {
    const { error } = await this.auth().resend({ type: 'signup', email: email.trim().toLowerCase(), options: { emailRedirectTo: `${location.origin}/auth/callback` } });
    if (error) throw error;
  }

  async signOut(): Promise<void> {
    const { error } = await this.auth().signOut({ scope: 'local' });
    if (error) throw error;
    this.currentSession.set(null);
  }

  async accessToken(): Promise<string> {
    const { data, error } = await this.auth().getSession();
    if (error || !data.session) throw { code: 'session_missing' };
    return data.session.access_token;
  }
}
