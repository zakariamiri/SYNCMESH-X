import { AfterViewInit, Component, DestroyRef, ElementRef, PLATFORM_ID, computed, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { LandingBrand } from './landing-brand';
import { Icon } from '../../shared/icon';
import { LandingHeader } from './landing-header';
import { ProductPreview } from './product-preview';
import { CollaborationDemo } from './collaboration-demo';
import { LANDING_FAQ, LANDING_STEPS } from './landing-content';

@Component({
  selector: 'app-landing-page', imports: [RouterLink, LandingBrand, Icon, LandingHeader, ProductPreview, CollaborationDemo],
  templateUrl: './landing-page.html',
  styleUrls: ['./landing-page.css', './landing-features.css', './landing-sections.css', './landing-responsive.css', './landing-mobile.css']
})
export class LandingPage implements AfterViewInit {
  readonly auth = inject(AuthService);
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly destroy = inject(DestroyRef);
  private readonly platform = inject(PLATFORM_ID);
  readonly connected = computed(() => !!this.auth.user());
  readonly entry = computed(() => this.connected() ? '/workspaces' : '/auth/register');
  readonly createQuery = computed(() => this.connected() ? { create: '1' } : null);
  readonly faqs = LANDING_FAQ;
  readonly steps = LANDING_STEPS;
  readonly year = new Date().getFullYear();

  ngAfterViewInit(): void {
    if (!isPlatformBrowser(this.platform) || typeof IntersectionObserver === 'undefined' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // Keep content visible by default; only enhance elements below the fold.
    const targets = this.element.nativeElement.querySelectorAll<HTMLElement>('[data-reveal]');
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) if (entry.isIntersecting) {
        entry.target.classList.add('is-revealed'); observer.unobserve(entry.target);
      }
    }, { threshold: .08 });
    for (const [index, target] of Array.from(targets).entries()) {
      target.style.transitionDelay = `${(index % 2) * 85}ms`;
      if (target.getBoundingClientRect().top > window.innerHeight) target.classList.add('will-reveal');
      observer.observe(target);
    }
    this.destroy.onDestroy(() => observer.disconnect());
  }
}
