import { Component, computed, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ProfileAvatar } from '../../../shared/profile-avatar';
import { Icon } from '../../../shared/icon';
import { KanbanPerson } from '../models/kanban.model';
@Component({selector:'kb-assignee-selector',imports:[FormsModule,ProfileAvatar,Icon],template:`
<details class="assignee-picker"><summary [attr.aria-disabled]="disabled()" (click)="onSummaryClick($event)"><app-icon name="users" [size]="16" /><span>{{ selected().length ? selected().length + ' responsable' + (selected().length > 1 ? 's' : '') : 'Non attribuée' }}</span><app-icon name="down" [size]="14" /></summary>
 @if (!disabled()) { <div class="picker-body"><label class="picker-search"><app-icon name="search" [size]="15" /><input placeholder="Rechercher un membre…" aria-label="Rechercher un responsable" [ngModel]="search()" [ngModelOptions]="{standalone:true}" (ngModelChange)="search.set($event)" /></label>
 <div class="picker-list">@for(person of people();track person.userId){<label class="picker-person"><input type="checkbox" [checked]="selected().includes(person.userId)" (change)="toggle(person.userId)" /><span class="person-avatar"><app-profile-avatar [name]="person.displayName" [url]="person.avatarUrl" /></span><span><strong>{{person.displayName}}</strong><small>{{person.email}}</small></span></label>}@empty{<p>Aucun membre disponible.</p>}</div></div>}
</details>
@if(selectedPeople().length){<div class="selected-people">@for(person of selectedPeople();track person.userId){<span><span class="person-avatar"><app-profile-avatar [name]="person.displayName" [url]="person.avatarUrl" /></span>{{person.displayName}}</span>}</div>}
`,styles:`
:host{display:block}.assignee-picker{border:1px solid #ccd3c5;border-radius:7px;background:#fffefa}summary{display:flex;align-items:center;gap:8px;padding:10px 12px;list-style:none;cursor:pointer;font-size:12px}summary span{flex:1}summary[aria-disabled=true]{cursor:default;color:#707a6d}.picker-body{padding:8px;border-top:1px solid #e1e4d9}.picker-search{display:flex;gap:7px;align-items:center;padding:7px;border:1px solid #d8ddcf;border-radius:5px}.picker-search input{width:100%;border:0;outline:0;background:transparent;font:inherit;font-size:12px}.picker-list{max-height:190px;overflow:auto;margin-top:6px}.picker-person{display:flex;gap:9px;align-items:center;padding:8px 4px;cursor:pointer}.picker-person:hover{background:#eff2e8}.picker-person input{accent-color:#285b47}.picker-person strong,.picker-person small{display:block;font-size:12px;font-weight:500}.picker-person small{font-size:10px;color:#707a6d;margin-top:3px}.person-avatar{display:inline-block;width:25px;height:25px;flex-shrink:0;background:#e4ebdd;color:#285b47;border-radius:50%;font-size:9px;font-weight:600}.selected-people{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}.selected-people>span{display:flex;align-items:center;gap:5px;font-size:11px}.selected-people .person-avatar{width:21px;height:21px}.picker-list p{font-size:12px;color:#707a6d}summary:focus-visible{outline:2px solid #2f6955;outline-offset:2px}`})
export class TaskAssigneeSelector {
 readonly members=input<KanbanPerson[]>([]);readonly selected=input<string[]>([]);readonly disabled=input(false);readonly changed=output<string[]>();readonly search=signal('');
 readonly people=computed(()=>this.members().filter(p=>p.role!=='VIEWER'&&(p.displayName+' '+p.email).toLocaleLowerCase('fr').includes(this.search().trim().toLocaleLowerCase('fr'))));
 readonly selectedPeople=computed(()=>this.members().filter(p=>this.selected().includes(p.userId)));
 // Angular cancels the native <details> toggle when a click listener returns false.
 onSummaryClick(event:Event):void {if(this.disabled())event.preventDefault();}
 toggle(id:string){if(this.disabled())return;this.changed.emit(this.selected().includes(id)?this.selected().filter(value=>value!==id):[...this.selected(),id]);}
}
