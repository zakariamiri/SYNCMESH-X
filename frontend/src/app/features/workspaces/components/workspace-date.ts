import { Component, computed } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { map, timer } from 'rxjs';
import { Icon } from '../../../shared/icon';

@Component({
  selector: 'wm-date', imports: [Icon],
  template: `<time [attr.datetime]="iso()" [attr.title]="fullDate()"><span class="wm-date-icon"><app-icon name="calendar" [size]="16" /></span><span class="wm-date-label">{{ label() }}</span></time>`,
  styles: `:host { display: inline-flex; flex-shrink: 0; }
    time { display: inline-flex; align-items: center; gap: 9px; min-height: 40px; padding: 5px 12px 5px 6px; border: 1px solid var(--wm-border); border-radius: 8px; background: var(--wm-sidebar); color: var(--wm-text); font-size: 12px; font-weight: 500; white-space: nowrap; }
    .wm-date-icon { display: inline-flex; align-items: center; justify-content: center; width: 28px; height: 28px; border: 1px solid #d9e2cf; border-radius: 6px; background: #e7edde; color: var(--wm-accent); }
    .wm-date-label { display: block; }
    .wm-date-label::first-letter { text-transform: uppercase; }
    @media (max-width: 600px) { time { font-size: 11px; padding-right: 9px; } }`
})
export class WorkspaceDate {
  private readonly now = toSignal(timer(0, 60000).pipe(map(() => new Date())), { initialValue: new Date() });
  readonly label = computed(() => new Intl.DateTimeFormat('fr-FR', { timeZone: 'Africa/Casablanca', weekday: 'long', day: 'numeric', month: 'long' }).format(this.now()));
  readonly fullDate = computed(() => new Intl.DateTimeFormat('fr-FR', { timeZone: 'Africa/Casablanca', dateStyle: 'full' }).format(this.now()));
  readonly iso = computed(() => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Casablanca', year: 'numeric', month: '2-digit', day: '2-digit' }).format(this.now()));
}
