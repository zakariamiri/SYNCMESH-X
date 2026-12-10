import { Component, effect, inject, input, output, untracked } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { TaskAssigneeSelector } from './task-assignee-selector';
import { Board, PRIORITIES, Priority, Task, TaskInput } from '../models/kanban.model';
@Component({selector:'kb-task-form',imports:[ReactiveFormsModule,TaskAssigneeSelector],templateUrl:'./task-form.html',styleUrl:'./task-form.css'})
export class TaskForm {
 readonly board=input.required<Board>();readonly task=input<Task|null>(null);readonly columnId=input('');readonly disabled=input(false);readonly busy=input(false);readonly label=input('Enregistrer');readonly saved=output<TaskInput>();
 readonly priorities=PRIORITIES;private readonly fb=inject(FormBuilder);private loaded='';
 readonly form=this.fb.nonNullable.group({title:['',[Validators.required,Validators.maxLength(200),Validators.pattern(/\S/)]],description:['',Validators.maxLength(10000)],columnId:['',Validators.required],priority:['MEDIUM' as Priority,Validators.required],dueDate:[''],assigneeIds:[[] as string[]],labels:['']});
 constructor(){effect(()=>{const task=this.task(),board=this.board(),column=this.columnId(),disabled=this.disabled()||this.busy();untracked(()=>{const key=task?.id??'new';if(this.loaded!==key){this.loaded=key;this.reset();}else if(!task&&column&&!this.form.dirty)this.form.controls.columnId.setValue(column);if(disabled)this.form.disable({emitEvent:false});else this.form.enable({emitEvent:false});});});}
 reset(){const t=this.task(),b=this.board();this.form.reset({title:t?.title??'',description:t?.description??'',columnId:t?.columnId??this.columnId()??b.columns[0]?.id??'',priority:t?.priority??'MEDIUM',dueDate:t?.dueDate??'',assigneeIds:t?.assigneeIds??[],labels:t?.labels.join(', ')??''});if(!this.form.controls.columnId.value)this.form.controls.columnId.setValue(b.columns[0]?.id??'');}
 submit(){if(this.disabled()||this.busy())return;this.form.markAllAsTouched();if(this.form.invalid)return;const v=this.form.getRawValue();const labels=[...new Set(v.labels.split(',').map(s=>s.trim()).filter(Boolean))];if(labels.length>8||labels.some(s=>s.length>32)){this.form.controls.labels.setErrors({labels:true});return;}this.saved.emit({title:v.title.trim(),description:v.description,columnId:v.columnId,priority:v.priority,dueDate:v.dueDate||null,assigneeIds:v.assigneeIds,labels});}
}
