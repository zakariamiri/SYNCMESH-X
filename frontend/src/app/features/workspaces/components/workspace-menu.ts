import { Directive, ElementRef, HostListener, inject } from '@angular/core';
@Directive({ selector: 'details[wmMenu]' })
export class WorkspaceMenu {
  private readonly element = inject<ElementRef<HTMLDetailsElement>>(ElementRef);
  @HostListener('document:click', ['$event']) outside(event: MouseEvent): void {
    if (!this.element.nativeElement.contains(event.target as Node)) this.element.nativeElement.open = false;
  }
  @HostListener('document:keydown.escape') escape(): void {
    if (this.element.nativeElement.open) { this.element.nativeElement.open = false; this.element.nativeElement.querySelector('summary')?.focus(); }
  }
}
