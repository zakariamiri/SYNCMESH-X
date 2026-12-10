import { Component, computed, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService, authErrorMessage, SocialProvider } from '../../core/auth/auth.service';
import { Brand } from '../../shared/brand';
import { Icon } from '../../shared/icon';
import { WorkspacePreview } from './workspace-preview';
export type AuthMode = 'login' | 'register' | 'forgot' | 'reset';
@Component({ selector: 'app-auth-page', imports: [ReactiveFormsModule, RouterLink, Brand, Icon, WorkspacePreview], templateUrl: './auth-page.html', styleUrl: './auth-page.css' })
export class AuthPage {
  readonly mode = input<AuthMode>('login');
  readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);
  readonly busy = signal<string | null>(null);
  readonly error = signal(''); readonly success = signal('');
  readonly socialFailure = signal(false);
  readonly showPassword = signal(false); readonly submitted = signal(false);
  readonly confirmationEmail = signal(''); readonly resendDone = signal(false);
  readonly passwordValue = signal('');
  readonly passwordRules = computed(() => [
    { label: '8 caractères minimum', valid: this.passwordValue().length >= 8 },
    { label: 'Majuscule, minuscule et chiffre', valid: /[a-z]/.test(this.passwordValue()) && /[A-Z]/.test(this.passwordValue()) && /\d/.test(this.passwordValue()) }
  ]);
  readonly form = this.fb.nonNullable.group({ fullName: ['', [Validators.maxLength(100)]], email: ['', [Validators.required, Validators.email, Validators.maxLength(254)]], password: ['', [Validators.required]] });
  focusForm(event: Event): void {
    event.preventDefault(); document.getElementById('auth-content')?.focus();
  }
  fieldError(field: 'fullName' | 'email' | 'password'): boolean {
    const control = this.form.controls[field]; return control.invalid && (control.touched || this.submitted());
  }
  async submit(): Promise<void> {
    if (this.busy()) return;
    this.submitted.set(true); this.error.set(''); this.success.set(''); this.socialFailure.set(false);
    const mode = this.mode(); const { fullName, email, password } = this.form.getRawValue();
    if (mode === 'register') this.form.controls.fullName.setValidators([Validators.required, Validators.minLength(2), Validators.maxLength(100), Validators.pattern(/\S.*\S/)]);
    if (mode === 'register' || mode === 'reset') this.form.controls.password.setValidators([Validators.required, Validators.minLength(8), Validators.pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)[\s\S]*$/)]);
    if (mode === 'forgot') this.form.controls.password.clearValidators();
    if (mode === 'reset') this.form.controls.email.clearValidators();
    Object.values(this.form.controls).forEach(c => c.updateValueAndValidity());
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      const firstInvalid = (['fullName', 'email', 'password'] as const).find(field => this.form.controls[field].invalid);
      if (firstInvalid) document.getElementById(firstInvalid)?.focus();
      return;
    }
    this.busy.set('email');
    try {
      if (mode === 'login') { await this.auth.signIn(email, password); await this.router.navigateByUrl('/workspaces'); }
      else if (mode === 'register') { if (await this.auth.signUp(fullName, email, password)) await this.router.navigateByUrl('/workspaces'); else this.confirmationEmail.set(email.trim()); }
      else if (mode === 'forgot') { await this.auth.sendPasswordReset(email); this.success.set('Si un compte correspond à cette adresse, vous recevrez un lien pour choisir un nouveau mot de passe.'); }
      else { await this.auth.updatePassword(password); this.success.set('Votre mot de passe a été modifié. Vous pouvez maintenant vous connecter.'); this.form.reset(); }
    } catch (error) { this.error.set(authErrorMessage(error)); }
    finally { this.busy.set(null); }
  }
  async social(provider: SocialProvider): Promise<void> {
    if (this.busy()) return; this.error.set(''); this.socialFailure.set(false); this.busy.set(provider);
    try { await this.auth.signInWithProvider(provider); }
    catch (error) { this.socialFailure.set(true); this.error.set(authErrorMessage(error, provider)); }
    finally { this.busy.set(null); }
  }
  async resend(): Promise<void> {
    if (this.busy() || this.resendDone()) return; this.busy.set('resend'); this.error.set('');
    try { await this.auth.resendConfirmation(this.confirmationEmail()); this.resendDone.set(true); }
    catch (error) { this.error.set(authErrorMessage(error)); }
    finally { this.busy.set(null); }
  }
}
