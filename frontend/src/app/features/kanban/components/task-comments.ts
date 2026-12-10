import { Component, effect, inject, signal, untracked } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ProfileAvatar } from '../../../shared/profile-avatar';
import { Icon } from '../../../shared/icon';
import { KanbanStore } from '../state/kanban.store';
import { TaskComment } from '../models/kanban.model';
@Component({selector:'kb-task-comments',imports:[DatePipe,FormsModule,ProfileAvatar,Icon],template:`
<section class="comments"><h3>Commentaires <span>{{store.detail()?.comments?.totalElements ?? 0}}</span></h3>
 @for(comment of store.detail()?.comments?.content ?? [];track comment.id){<article><span class="avatar"><app-profile-avatar [name]="comment.authorName" [url]="photo(comment.authorId)" /></span><div class="body"><header><strong>{{comment.authorName}}</strong><time>{{comment.createdAt | date:'dd/MM · HH:mm'}}</time></header>
 @if(editing()===comment.id){<textarea aria-label="Modifier le commentaire" [ngModel]="edited()" (ngModelChange)="edited.set($event)" maxlength="4000" rows="3"></textarea><div class="actions"><button class="wm-button" (click)="editing.set('')" [disabled]="store.busy()">Annuler</button><button class="wm-button" (click)="update(comment,false)" [disabled]="store.busy()||!edited().trim()">Enregistrer</button></div>}@else{<p>{{comment.content}}</p>@if(comment.updatedAt!==comment.createdAt){<small>Modifié</small>}@if(comment.canEdit){<div class="actions"><button type="button" (click)="editing.set(comment.id); edited.set(comment.content)" [disabled]="store.busy()">Modifier</button><button type="button" (click)="removing.set(comment.id)" [disabled]="store.busy()">Supprimer</button></div>}}
 @if(removing()===comment.id){<div class="confirm">Supprimer ce commentaire ?<button class="wm-button" (click)="removing.set('')">Annuler</button><button class="wm-button" [disabled]="store.busy()" (click)="update(comment,true)">Supprimer</button></div>}
 </div></article>}@empty{<p class="empty">Les échanges de l’équipe apparaîtront ici.</p>}
 @if((store.detail()?.comments?.number ?? 0)+1<(store.detail()?.comments?.totalPages ?? 0)){<button class="wm-button" [disabled]="store.detailLoading()" (click)="store.more('comments')">Commentaires suivants</button>}
 @if(store.board()?.canCreate&&!store.selectedTask()?.archived){<form (ngSubmit)="add()"><textarea aria-label="Nouveau commentaire" placeholder="Ajouter un commentaire…" rows="3" [ngModel]="content()" (ngModelChange)="content.set($event)" name="comment" maxlength="4000" [disabled]="store.busy()"></textarea><button class="wm-button" type="submit" [disabled]="store.busy()||!content().trim()"><app-icon name="comment" [size]="14" /> Commenter</button></form>}
</section>
`,styles:`
:host{display:block}.comments h3{font-size:13px;font-weight:600;margin:0 0 18px}.comments h3 span{font-size:10px;color:#73806c;margin-left:5px}article{display:flex;gap:10px;margin:19px 0}.avatar{flex-shrink:0;width:27px;height:27px;background:#e5ebdf;color:#315d46;border-radius:50%;font-size:9px;font-weight:600}.body{min-width:0;flex:1}header{display:flex;gap:8px;justify-content:space-between;align-items:center}strong{font-size:11px;font-weight:600}time,small{font-size:9px;color:#788370}p{white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px;line-height:1.7;margin:6px 0;color:#435444}.actions{display:flex;gap:10px;margin-top:7px}.actions>button:not(.wm-button){border:0;background:none;padding:0;color:#6b7b63;cursor:pointer;font-size:10px}.empty{color:#87907c;font-size:11px}textarea{box-sizing:border-box;width:100%;border:1px solid #d4daca;border-radius:7px;background:#fffefa;color:#25392f;padding:10px;font:12px/1.6 'Inter Variable',Inter,sans-serif;resize:vertical;outline:0}textarea:focus{border-color:#668970}form{margin-top:18px;display:grid;gap:8px;justify-items:end}.confirm{display:flex;gap:6px;align-items:center;flex-wrap:wrap;font-size:11px;margin-top:8px}.confirm button{font-size:10px}
`})
export class TaskComments {
 readonly store=inject(KanbanStore);readonly content=signal('');readonly editing=signal('');readonly edited=signal('');readonly removing=signal('');
 constructor(){effect(()=>{const id=this.store.selectedId();untracked(()=>{this.content.set('');this.editing.set('');this.edited.set('');this.removing.set('');});});}
 photo(id:string){return this.store.board()?.people.find(p=>p.userId===id)?.avatarUrl;}
 add(){const task=this.store.selectedTask();if(!task||!this.content().trim())return;this.store.command('POST','/tasks/'+task.id+'/comments',{content:this.content().trim()},()=>this.content.set(''));}
 update(comment:TaskComment,remove:boolean){const task=this.store.selectedTask();if(!task)return;this.store.command(remove?'DELETE':'PATCH','/tasks/'+task.id+'/comments/'+comment.id,{version:comment.version,content:remove?comment.content:this.edited().trim()},()=>{this.editing.set('');this.removing.set('');});}
}
