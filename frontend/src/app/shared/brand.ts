import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-brand', imports: [RouterLink],
  template: `<a routerLink="/" aria-label="MeshX, accueil" class="brand"><span class="brand-image"><img src="/brand/meshx-logo.png" alt="MeshX" width="3000" height="3000" fetchpriority="high" /></span><span class="brand-divider"></span><span class="brand-caption">L’espace du collectif.</span></a>`
})
export class Brand {}
