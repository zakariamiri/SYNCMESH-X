import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'landing-brand', imports: [RouterLink],
  // The original is 2000 × 2000. This viewBox removes only its blank margins;
  // every part of the supplied mark remains visible, without stretching it.
  template: `<a routerLink="/" aria-label="MeshX, accueil"><svg viewBox="280 565 1400 870" role="img" aria-label="MeshX" width="140" height="87" preserveAspectRatio="xMidYMid meet"><image href="/brand/meshx-logo_1.png" width="2000" height="2000" preserveAspectRatio="xMidYMid meet" /></svg></a>`,
  styles: `:host{display:inline-flex;flex-shrink:0}a{display:inline-flex;align-items:center}svg{display:block;width:128px;height:auto;overflow:visible;object-fit:contain}@media(max-width:480px){svg{width:105px}}`
})
export class LandingBrand {}
