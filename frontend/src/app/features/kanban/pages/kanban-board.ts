import { Component, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { CdkDrag, CdkDragDrop, CdkDragHandle, CdkDropList } from '@angular/cdk/drag-drop';
import { Icon } from '../../../shared/icon';
import { ProfileAvatar } from '../../../shared/profile-avatar';
import { WorkspaceDialog } from '../../workspaces/components/workspace-dialog';
import { KanbanService } from '../services/kanban.service';
import { KanbanStore } from '../state/kanban.store';
import { BoardColumn, Task, TaskInput } from '../models/kanban.model';
import { KanbanFilters } from '../components/kanban-filters';
import { KanbanColumn } from '../components/kanban-column';
import { ColumnSettingsDialog } from '../components/column-settings-dialog';
import { TaskForm } from '../components/task-form';
import { TaskDetailsPanel } from '../components/task-details-panel';
@Component({selector:'kb-kanban-board',providers:[KanbanService,KanbanStore],imports:[FormsModule,Icon,ProfileAvatar,WorkspaceDialog,KanbanFilters,KanbanColumn,ColumnSettingsDialog,TaskForm,TaskDetailsPanel,CdkDropList,CdkDrag,CdkDragHandle],templateUrl:'./kanban-board.html',styleUrl:'./kanban-board.css'})
export class KanbanBoard {
 readonly store=inject(KanbanStore);private readonly route=inject(ActivatedRoute);private readonly router=inject(Router);
 readonly create=signal(false);readonly initialColumn=signal('');readonly columnDialog=signal(false);readonly editingColumn=signal<BoardColumn|null>(null);readonly deletingColumn=signal(false);readonly rename=signal(false);readonly boardName=signal('');
 private readonly query=toSignal(this.route.queryParamMap,{initialValue:this.route.snapshot.queryParamMap});
 readonly columnIds=computed(()=>this.store.board()?.columns.map(c=>'kb-column-'+c.id)??[]);
 readonly readOnly=computed(()=>!this.store.board()?.canCreate);
 constructor(){
  effect(()=>{const key=this.store.scopeKey();untracked(()=>{this.create.set(false);this.columnDialog.set(false);this.rename.set(false);this.store.open();});});
  effect(()=>{const board=this.store.board(),id=this.query().get('task');if(board&&id&&id!==this.store.selectedId())untracked(()=>{if(board.tasks.some(t=>t.id===id))this.store.openTask(id);else this.store.error.set('Cette tâche n’existe pas dans ce projet ou n’est plus accessible.');});});
 }
 tasks(columnId:string){return this.store.visibleTasks().filter(t=>t.columnId===columnId).sort((a,b)=>a.position-b.position||a.id.localeCompare(b.id));}
 newTask(columnId=''){if(!this.store.board()?.canCreate||this.store.busy())return;this.initialColumn.set(columnId||this.store.board()?.columns[0]?.id||'');this.create.set(true);this.store.error.set('');}
 createTask(input:TaskInput){this.store.command('POST','/tasks',{...input},()=>this.create.set(false));}
 openTask(id:string){this.store.openTask(id);void this.router.navigate([],{relativeTo:this.route,queryParams:{task:id},queryParamsHandling:'merge',replaceUrl:true});}
 closeTask(){this.store.closeTask();void this.router.navigate([],{relativeTo:this.route,queryParams:{task:null},queryParamsHandling:'merge',replaceUrl:true});}
 dropTask(column:BoardColumn,event:CdkDragDrop<Task[]>){const task=event.item.data as Task;if(event.previousContainer===event.container&&event.previousIndex===event.currentIndex)return;this.store.move(task.id,column.id,event.currentIndex);}
 dropColumn(event:CdkDragDrop<BoardColumn[]>){const board=this.store.board();if(!board?.canManage||event.previousIndex===event.currentIndex)return;const ids=board.columns.map(c=>c.id);const [id]=ids.splice(event.previousIndex,1);ids.splice(event.currentIndex,0,id);this.store.command('PATCH','/columns/reorder',{columnIds:ids});}
 shiftColumn(column:BoardColumn,offset:number){const board=this.store.board();if(!board)return;const ids=board.columns.map(c=>c.id),from=ids.indexOf(column.id),to=from+offset;if(to<0||to>=ids.length)return;[ids[from],ids[to]]=[ids[to],ids[from]];this.store.command('PATCH','/columns/reorder',{columnIds:ids});}
 configureColumn(column:BoardColumn|null,remove=false){if(!this.store.board()?.canManage||this.store.busy())return;this.editingColumn.set(column);this.deletingColumn.set(remove);this.columnDialog.set(true);this.store.error.set('');}
 renameBoard(){if(!this.boardName().trim()||this.boardName().length>120)return;this.store.command('PATCH','',{name:this.boardName().trim()},()=>this.rename.set(false));}
}
