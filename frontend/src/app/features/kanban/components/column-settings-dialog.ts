import { Component, effect, inject, input, output, untracked } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { WorkspaceDialog } from '../../workspaces/components/workspace-dialog';
import { Board, BoardColumn } from '../models/kanban.model';
import { KanbanStore } from '../state/kanban.store';
@Component({selector:'kb-column-settings',imports:[WorkspaceDialog,ReactiveFormsModule],template:`
<wm-dialog [title]="remove()?'Supprimer la colonne ?':column()?'Modifier la colonne':'Nouvelle colonne'" [busy]="store.busy()" (closed)="closed.emit()">
 <form [formGroup]="form" (ngSubmit)="submit()" class="column-form">
 @if(remove()){<p>Les tâches actives et archivées doivent être déplacées dans une autre colonne avant la suppression.</p><label>Déplacer les tâches vers<select formControlName="target">@for(candidate of store.board()?.columns ?? [];track candidate.id){@if(candidate.id!==column()?.id){<option [value]="candidate.id">{{candidate.name}}</option>}}</select></label>}@else{
 <label>Nom de la colonne<input formControlName="name" maxlength="80" placeholder="Ex. En revue" /></label><label class="color">Couleur d’identification<input type="color" formControlName="color" /></label><label class="complete"><input type="checkbox" formControlName="completed" />Cette colonne contient les tâches terminées</label>}
 @if(store.error()){<p class="error" role="alert">{{store.error()}}</p>}
 <footer><button type="button" class="wm-button" [disabled]="store.busy()" (click)="closed.emit()">Annuler</button><button type="submit" class="wm-button wm-button-primary" [disabled]="store.busy()||(!remove()&&form.invalid)">{{store.busy()?'Enregistrement…':remove()?'Déplacer et supprimer':'Enregistrer'}}</button></footer>
 </form></wm-dialog>`,styles:`
.column-form{display:grid;gap:20px;padding:22px;font-family:'Inter Variable',Inter,sans-serif}.column-form label{display:grid;gap:8px;font-size:12px;color:#3b5540}.column-form input:not([type=checkbox]),select{padding:9px;border:1px solid #cdd5c1;border-radius:6px;background:#fffefa;color:#25392f;font:12px 'Inter Variable',Inter,sans-serif}.column-form .color{display:flex;justify-content:space-between;align-items:center}.color input{width:60px;height:38px;cursor:pointer}.column-form .complete{display:flex;align-items:center;gap:8px}.complete input{accent-color:#2f6955}.column-form p{font-size:12px;color:#75826a;line-height:1.7;margin:0}.column-form .error{color:#ac4b33}footer{display:flex;justify-content:flex-end;gap:8px;border-top:1px solid #e0e5d7;padding-top:17px}
`})
export class ColumnSettingsDialog {
 readonly store=inject(KanbanStore);readonly column=input<BoardColumn|null>(null);readonly remove=input(false);readonly closed=output<void>();private readonly fb=inject(FormBuilder);
 readonly form=this.fb.nonNullable.group({name:['',[Validators.required,Validators.pattern(/\S/),Validators.maxLength(80)]],color:['#7d8b75',Validators.pattern(/^#[0-9a-fA-F]{6}$/)],completed:[false],target:['']});
 constructor(){effect(()=>{const c=this.column();untracked(()=>this.form.reset({name:c?.name??'',color:c?.color??'#7d8b75',completed:c?.completed??false,target:this.store.board()?.columns.find(value=>value.id!==c?.id)?.id??''}));});}
 submit(){if(this.store.busy()||this.store.loading()||!this.store.board()?.canManage)return;const c=this.column(),v=this.form.getRawValue();if(this.remove()){if(c)this.store.command('DELETE','/columns/'+c.id,{targetColumnId:v.target||null},()=>this.closed.emit());return;}this.form.markAllAsTouched();if(this.form.invalid)return;this.store.command(c?'PATCH':'POST','/columns'+(c?'/'+c.id:''),{name:v.name.trim(),color:v.color,completed:v.completed},()=>this.closed.emit());}
}
