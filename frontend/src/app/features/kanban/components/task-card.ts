import { Component, computed, input, output } from '@angular/core';
import { DatePipe } from '@angular/common';
import { Icon } from '../../../shared/icon';
import { ProfileAvatar } from '../../../shared/profile-avatar';
import { KanbanPerson, PRIORITIES, Task } from '../models/kanban.model';
@Component({selector:'kb-task-card',imports:[DatePipe,Icon,ProfileAvatar],template:`
<button type="button" class="task-card" [class.completed]="completed()" (click)="opened.emit()" [attr.aria-label]="'Ouvrir la tâche '+task().title">
 <div class="card-top"><span class="priority" [class]="'priority '+task().priority.toLowerCase()"><i></i>{{priority()}}</span>@if(task().archived){<span class="archived"><app-icon name="archive" [size]="12" /> Archivée</span>}@else if(completed()){<app-icon name="circleCheck" [size]="14" />}</div>
 <strong>{{task().title}}</strong>
 @if(task().labels.length){<div class="card-labels">@for(label of task().labels;track label){<span>{{label}}</span>}</div>}
 <div class="card-bottom"><div class="card-meta">@if(task().dueDate){<span class="due" [class.late]="late()" [class.soon]="soon()" [title]="completed()?'Tâche terminée':late()?'Échéance dépassée':soon()?'Échéance proche':'Échéance'"><app-icon name="calendar" [size]="13" />{{task().dueDate | date:'dd/MM'}}</span>}@if(task().commentCount){<span><app-icon name="comment" [size]="13" />{{task().commentCount}}</span>}</div>
 <div class="avatars">@for(person of assigned().slice(0,3);track person.userId){<span [title]="person.displayName" class="avatar"><app-profile-avatar [name]="person.displayName" [url]="person.avatarUrl" /></span>}@if(assigned().length>3){<span class="avatar count">+{{assigned().length-3}}</span>}@if(!assigned().length){<span class="unassigned" title="Non attribuée"><app-icon name="user" [size]="14" /></span>}</div></div>
</button>`,styleUrl:'./task-card.css'})
export class TaskCard{
 readonly task=input.required<Task>();readonly people=input<KanbanPerson[]>([]);readonly completed=input(false);readonly opened=output<void>();
 readonly assigned=computed(()=>this.people().filter(p=>this.task().assigneeIds.includes(p.userId)));readonly priority=computed(()=>PRIORITIES.find(p=>p.value===this.task().priority)?.label);
 late(){return !this.completed()&&!!this.task().dueDate&&this.task().dueDate!<this.today();}
 soon(){const due=this.task().dueDate;if(!due||this.completed()||this.late())return false;const now=new Date();now.setDate(now.getDate()+3);return due<=this.today(now);}
 private today(now=new Date()){return now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0')+'-'+String(now.getDate()).padStart(2,'0');}
}
