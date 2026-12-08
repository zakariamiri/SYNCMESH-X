import { afterNextRender, Component, ElementRef, input, OnDestroy, output, viewChild } from '@angular/core';
import { Icon } from '../../../shared/icon';
let dialogId = 0;
@Component({
  selector: 'wm-dialog', imports: [Icon],
  template: `<dialog #surface class="wm-dialog" [attr.aria-labelledby]="titleId" (cancel)="cancel($event)" (click)="backdrop($event)"><div class="wm-dialog-header"><div><h2 [id]="titleId">{{ title() }}</h2>@if (description()) { <p>{{ description() }}</p> }</div><button type="button" class="wm-icon-button" aria-label="Fermer la fenêtre" [disabled]="busy()" (click)="closed.emit()"><app-icon name="close" [size]="20" /></button></div><ng-content /></dialog>`
})
export class WorkspaceDialog implements OnDestroy {
  readonly title = input.required<string>(); readonly description = input(''); readonly busy = input(false); readonly closed = output<void>();
  readonly titleId = `wm-dialog-${++dialogId}`; readonly surface = viewChild.required<ElementRef<HTMLDialogElement>>('surface');
  private readonly previousFocus = document.activeElement as HTMLElement | null;
  constructor() { afterNextRender(() => { const dialog = this.surface().nativeElement; dialog.showModal(); (dialog.querySelector<HTMLElement>('input, select, textarea') ?? dialog.querySelector<HTMLElement>('button'))?.focus(); }); }
  cancel(event: Event): void { event.preventDefault(); if (!this.busy()) this.closed.emit(); }
  backdrop(event: MouseEvent): void { if (event.target === this.surface().nativeElement) { const rect = this.surface().nativeElement.getBoundingClientRect(); if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) this.cancel(event); } }
  ngOnDestroy(): void { this.surface().nativeElement.close(); if (this.previousFocus?.isConnected) this.previousFocus.focus(); }
}
