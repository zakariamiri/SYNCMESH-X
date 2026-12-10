import { Component, signal } from '@angular/core';
import { Icon } from '../../shared/icon';

export type PreviewModule = 'board' | 'document' | 'calendar';
@Component({
  selector: 'landing-product-preview', imports: [Icon],
  templateUrl: './product-preview.html', styleUrls: ['./product-preview.css', './product-preview-responsive.css']
})
export class ProductPreview {
  readonly selected = signal<PreviewModule>('board');
  readonly taskColumn = signal(1);
  readonly columns = ['À faire', 'En cours', 'Terminé'];
  readonly modules: { id: PreviewModule; label: string; icon: 'board' | 'document' | 'calendar' }[] = [
    { id: 'board', label: 'Kanban', icon: 'board' },
    { id: 'document', label: 'Documents', icon: 'document' },
    { id: 'calendar', label: 'Réunions', icon: 'calendar' }
  ];
  moveTask(): void { this.taskColumn.update(current => (current + 1) % this.columns.length); }
}
