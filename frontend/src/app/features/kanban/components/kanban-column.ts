import { Component, input, output } from '@angular/core';
import { CdkDrag, CdkDragDrop, CdkDragPlaceholder, CdkDropList } from '@angular/cdk/drag-drop';
import { BoardColumn, KanbanPerson, Task } from '../models/kanban.model';
import { TaskCard } from './task-card';
@Component({selector:'kb-kanban-column',imports:[CdkDropList,CdkDrag,CdkDragPlaceholder,TaskCard],template:`
<div class="column-list" cdkDropList [id]="'kb-column-'+column().id" [cdkDropListData]="tasks()" [cdkDropListConnectedTo]="connected()" [cdkDropListDisabled]="disabled()" (cdkDropListDropped)="dropped.emit($event)">
 @for(task of tasks();track task.id){<div cdkDrag [cdkDragData]="task" [cdkDragDisabled]="disabled()||!task.canEdit" class="task-drag"><div *cdkDragPlaceholder class="task-placeholder"></div><kb-task-card [task]="task" [people]="people()" [completed]="column().completed" (opened)="opened.emit(task.id)" /></div>}
 @empty{<div class="column-empty">{{filtered()?'Aucune tâche correspondante':'Aucune tâche pour le moment'}}</div>}
</div>`,styles:`
.column-list{display:flex;flex-direction:column;gap:10px;min-height:160px;padding:4px 10px 10px}.task-drag{border-radius:8px}.task-placeholder{min-height:115px;background:#e5ebdc;border:1px dashed #a6b69a;border-radius:8px}.column-empty{padding:27px 12px;text-align:center;color:#8c967f;font:11px/1.6 'Inter Variable',Inter,sans-serif}.cdk-drag-preview{box-sizing:border-box;box-shadow:0 7px 20px #203c2920;border-radius:8px}.cdk-drag-animating{transition:transform 180ms cubic-bezier(.2,0,0,1)}.cdk-drop-list-dragging .task-drag:not(.cdk-drag-placeholder){transition:transform 180ms cubic-bezier(.2,0,0,1)}@media(prefers-reduced-motion:reduce){.cdk-drag-animating,.cdk-drop-list-dragging .task-drag:not(.cdk-drag-placeholder){transition:none}}
`})
export class KanbanColumn {
 readonly column=input.required<BoardColumn>();readonly tasks=input<Task[]>([]);readonly people=input<KanbanPerson[]>([]);readonly connected=input<string[]>([]);readonly disabled=input(false);readonly filtered=input(false);
 readonly dropped=output<CdkDragDrop<Task[]>>();readonly opened=output<string>();
}
