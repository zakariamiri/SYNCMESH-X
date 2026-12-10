import { Component, computed, signal } from '@angular/core';
import { Icon } from '../../shared/icon';

@Component({
  selector: 'landing-collaboration-demo', imports: [Icon],
  template: `
    <figure class="sync-demo">
      <div class="sync-top"><span><app-icon name="document" [size]="15" /> Notre prochain chapitre</span><span class="sync-status" [class.pending]="stage() === 1"><app-icon [name]="stage() === 1 ? 'clock' : 'cloud'" [size]="14" />{{ status() }}</span></div>
      <div class="sync-paper"><span class="draft-label">EXEMPLE DE DOCUMENT PARTAGÉ</span><h3>On avance mieux<br />quand on avance ensemble.</h3><p>Un même cap, des idées différentes.<br />Et de la place pour chaque voix.</p><div class="edit-line"><span class="edit-person">AL</span><span class="highlight">Faire simple. Faire ensemble.</span></div>
        @if (stage() > 0) { <div class="pending-edit"><span class="edit-person second">MS</span><span>Garder une trace des bonnes décisions.</span></div> }
      </div>
      <div class="sync-feedback" aria-live="polite"><span class="status-dot" [class.offline]="stage() === 1"></span>{{ feedback() }}</div>
      <div class="demo-controls"><span>{{ stage() + 1 }} / 3</span><button type="button" (click)="advance()">{{ action() }}<app-icon name="chevron" [size]="15" /></button></div>
      <figcaption>Simulation pédagogique · la synchronisation collaborative est en développement.</figcaption>
    </figure>`,
  styleUrl: './collaboration-demo.css'
})
export class CollaborationDemo {
  readonly stage = signal(0);
  readonly status = computed(() => ['En ligne', 'Hors ligne', 'Synchronisé'][this.stage()]);
  readonly feedback = computed(() => [
    'Deux collaborateurs, un document commun.',
    'Une modification locale en attente de connexion.',
    'Reconnexion : les modifications sont réunies dans cet exemple.'
  ][this.stage()]);
  readonly action = computed(() => ['Simuler une coupure', 'Simuler la reconnexion', 'Recommencer la démonstration'][this.stage()]);
  advance(): void { this.stage.update(value => (value + 1) % 3); }
}
