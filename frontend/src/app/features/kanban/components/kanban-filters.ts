import { Component, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Icon } from '../../../shared/icon';
import { KanbanFilters as Filters, KanbanPerson, PRIORITIES } from '../models/kanban.model';
@Component({selector:'kb-kanban-filters',imports:[FormsModule,Icon],template:`
<div class="filters"><label class="search"><app-icon name="search" [size]="16" /><input placeholder="Rechercher une tâche…" aria-label="Rechercher par titre" [ngModel]="value().search" (ngModelChange)="change('search',$event)" /></label>
 <select aria-label="Filtrer par responsable" [ngModel]="value().assignee" (ngModelChange)="change('assignee',$event)"><option value="">Tous les responsables</option>@for(person of people();track person.userId){<option [value]="person.userId">{{person.displayName}}</option>}</select>
 <select aria-label="Filtrer par priorité" [ngModel]="value().priority" (ngModelChange)="change('priority',$event)"><option value="">Toutes les priorités</option>@for(priority of priorities;track priority.value){<option [value]="priority.value">{{priority.label}}</option>}</select>
 <select aria-label="Filtrer par échéance" [ngModel]="value().due" (ngModelChange)="change('due',$event)"><option value="">Toutes les échéances</option><option value="OVERDUE">En retard</option><option value="SOON">Dans les 3 jours</option><option value="NONE">Sans échéance</option><option value="DONE">Terminées</option></select>
 <label class="mine"><input type="checkbox" [ngModel]="value().mine" (ngModelChange)="change('mine',$event)" />Mes tâches</label>
 <button type="button" class="reset" aria-label="Réinitialiser les filtres" title="Réinitialiser les filtres" (click)="reset.emit()"><app-icon name="restore" [size]="16" /></button>
</div>`,styles:`
.filters{display:flex;align-items:center;gap:9px;flex-wrap:wrap;padding:11px 13px;border:1px solid #d2d9c8;background:#f0f1e8;border-radius:8px;color:#455c43;font-family:'Inter Variable',Inter,sans-serif}.search{display:flex;align-items:center;gap:8px;flex:1;min-width:180px;background:#fffefa;border:1px solid #cdd5c1;border-radius:6px;padding:8px 10px}.search input{border:0;background:transparent;outline:0;width:100%;font:11px 'Inter Variable',Inter,sans-serif;color:#25392f}select{border:1px solid #cdd5c1;border-radius:6px;padding:8px;background:#fffefa;color:#53654a;font:11px 'Inter Variable',Inter,sans-serif;max-width:190px}.mine{display:flex;gap:6px;align-items:center;font-size:11px;white-space:nowrap}.mine input{accent-color:#2b624c}.reset{padding:8px;border:0;background:none;color:#66805e;cursor:pointer;display:flex;border-radius:5px}.reset:hover{background:#e4ebda}select:focus-visible,.reset:focus-visible,.search:focus-within{outline:2px solid #769466;outline-offset:2px}@media(max-width:700px){.search{flex-basis:100%}select{flex:1;max-width:none;min-width:120px}.mine{padding:5px 0}}
`})
export class KanbanFilters {
 readonly value=input.required<Filters>();readonly people=input<KanbanPerson[]>([]);readonly changed=output<Filters>();readonly reset=output<void>();readonly priorities=PRIORITIES;
 change<K extends keyof Filters>(key:K,value:Filters[K]){this.changed.emit({...this.value(),[key]:value});}
}
