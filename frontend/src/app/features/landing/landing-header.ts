import { Component, ElementRef, HostListener, inject, input, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LandingBrand } from './landing-brand';
import { Icon } from '../../shared/icon';

@Component({
  selector: 'landing-header', imports: [RouterLink, LandingBrand, Icon],
  templateUrl: './landing-header.html', styleUrl: './landing-header.css'
})
export class LandingHeader {
  readonly connected = input(false);
  readonly mobileOpen = signal(false);
  readonly toggle = viewChild<ElementRef<HTMLButtonElement>>('menuToggle');
  readonly links = [
    { href: '#fonctionnalites', label: 'Fonctionnalités' },
    { href: '#comment-ca-marche', label: 'Comment ça marche' },
    { href: '#collaboration', label: 'Collaboration' },
    { href: '#faq', label: 'FAQ' }
  ];
  @HostListener('document:keydown.escape') closeWithKeyboard(): void {
    if (!this.mobileOpen()) return;
    this.mobileOpen.set(false); this.toggle()?.nativeElement.focus();
  }
}
