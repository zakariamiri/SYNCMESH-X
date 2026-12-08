import { Component, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { Brand } from '../../shared/brand';
import { Icon } from '../../shared/icon';
@Component({
  selector: 'app-auth-callback', imports: [Brand, Icon, RouterLink],
  template: `<main class="callback-page"><app-brand /><section aria-live="polite">@if (error()) {<app-icon name="alert" [size]="36" /><h1>La connexion n’a pas abouti.</h1><p>{{ error() }}</p><a class="primary-button" routerLink="/auth/login">Revenir à la connexion</a>} @else {<app-icon name="loader" [size]="36" class="spin" /><h1>On vous ouvre la porte.</h1><p>Votre connexion est en cours de vérification…</p>}</section></main>`,
  styles: [`.callback-page{min-height:100dvh;padding:24px 5%}.callback-page section{max-width:520px;margin:15vh auto;text-align:center}.callback-page app-icon{color:#50734c}.callback-page h1{font-family:var(--font-display);font-size:2rem;letter-spacing:-.04em;margin:24px 0 12px}.callback-page p{color:#7c826e;line-height:1.7;margin-bottom:28px}`]
})
export class AuthCallback implements OnInit {
  readonly error = signal('');
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  async ngOnInit(): Promise<void> {
    await this.auth.initialize();
    if (this.route.snapshot.queryParamMap.has('error')) {
      this.error.set('La demande a été annulée, le lien a expiré ou ce fournisseur n’est pas encore disponible. Vous pouvez réessayer avec votre adresse email.');
    } else if (this.auth.user()) { await this.router.navigateByUrl('/workspaces', { replaceUrl: true }); }
    else { this.error.set(this.auth.startupError() || 'Ce lien n’est plus valide. Reconnectez-vous ou demandez un nouveau lien.'); }
  }
}
