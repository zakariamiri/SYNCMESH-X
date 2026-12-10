import { afterNextRender, Component, effect, ElementRef, inject, OnDestroy, output, signal, untracked, viewChild } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Icon } from '../../../shared/icon';
import { TaskForm } from './task-form';
import { TaskComments } from './task-comments';
import { TaskActivity } from './task-activity';
import { KanbanStore } from '../state/kanban.store';
import { TaskInput } from '../models/kanban.model';
@Component({selector:'kb-task-details',imports:[DatePipe,FormsModule,Icon,TaskForm,TaskComments,TaskActivity],templateUrl:'./task-details-panel.html',styleUrl:'./task-details-panel.css'})
export class TaskDetailsPanel implements OnDestroy{
 readonly store=inject(KanbanStore);readonly closed=output<void>();readonly dialog=viewChild.required<ElementRef<HTMLDialogElement>>('panel');readonly editor=viewChild(TaskForm);
 readonly section=signal('comments');readonly action=signal('');readonly confirmation=signal('');private previous=document.activeElement as HTMLElement|null;
 constructor(){effect(()=>{const id=this.store.selectedId();untracked(()=>{this.action.set('');this.confirmation.set('');this.section.set('comments');});});afterNextRender(()=>{this.dialog().nativeElement.showModal();this.dialog().nativeElement.querySelector<HTMLButtonElement>('button')?.focus();});}
 ngOnDestroy(){this.dialog().nativeElement.close();if(this.previous?.isConnected)this.previous.focus();}
 close(event?:Event){event?.preventDefault();if(!this.store.busy())this.closed.emit();}
 save(input:TaskInput){const task=this.store.selectedTask();if(!task)return;this.store.command('PATCH','/tasks/'+task.id,{...input,version:task.version},()=>this.editor()?.reset());}
 archive(){const task=this.store.selectedTask();if(!task)return;this.store.command('PATCH','/tasks/'+task.id+(task.archived?'/restore':'/archive'),{version:task.version},()=>this.action.set(''));}
 remove(){const task=this.store.selectedTask();if(!task||this.confirmation()!==task.title)return;this.store.command('DELETE','/tasks/'+task.id+'?confirmation='+encodeURIComponent(this.confirmation()),{version:task.version},()=>{this.action.set('');this.closed.emit();});}
}
