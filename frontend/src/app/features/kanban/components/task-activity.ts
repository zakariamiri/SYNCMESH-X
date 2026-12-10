import { Component, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { KanbanStore } from '../state/kanban.store';
@Component({selector:'kb-task-activity',imports:[DatePipe],template:`
<section><h3>Historique</h3><ol>@for(activity of store.detail()?.activities?.content ?? [];track activity.id){<li><p><strong>{{activity.actorName}}</strong> {{activity.description}}</p><time>{{activity.createdAt | date:'dd/MM/yyyy · HH:mm'}}</time></li>}@empty{<li>Aucune activité disponible.</li>}</ol>
@if((store.detail()?.activities?.number ?? 0)+1<(store.detail()?.activities?.totalPages ?? 0)){<button class="wm-button" [disabled]="store.detailLoading()" (click)="store.more('activities')">Afficher la suite</button>}</section>`,styles:`
h3{font-size:13px;font-weight:600;margin:0 0 17px}ol{list-style:none;padding:0 0 0 9px;margin:0}li{position:relative;border-left:1px solid #dfe4d7;padding:0 0 17px 16px;color:#6e7e65;font-size:11px}li:before{content:'';position:absolute;width:5px;height:5px;border-radius:50%;background:#94a58a;left:-3px;top:6px}p{margin:0;line-height:1.65;overflow-wrap:anywhere}strong{color:#3a5441;font-weight:550}time{display:block;font-size:9px;color:#89917f;margin-top:4px}
`}) export class TaskActivity {readonly store=inject(KanbanStore);}
