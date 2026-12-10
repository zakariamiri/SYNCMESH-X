import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { Subscription, timeout } from 'rxjs';
import { accountAvatar } from '../../../shared/profile-avatar';
import { Board, Task } from '../../kanban/models/kanban.model';
import { KanbanService } from '../../kanban/services/kanban.service';
import { FilesApi, StoredFile } from '../../files/files-api';
import { OverviewDocument, OverviewMeeting, upcomingMeetings, workspaceMeetings, WorkspaceOverviewData } from '../../workspaces/services/workspace-overview-data';
import { ProjectContextStore } from './project-context.store';

export function projectTaskSummary(board:Board,now:number) {
 const completed=new Set(board.columns.filter(column=>column.completed).map(column=>column.id));
 const tasks=board.tasks.filter(task=>!task.archived),done=tasks.filter(task=>completed.has(task.columnId));
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Casablanca',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(now));
 const overdue=tasks.filter(task=>!completed.has(task.columnId)&&task.dueDate!==null&&task.dueDate<today);
 const overdueIds=new Set(overdue.map(task=>task.id));
 const pending=tasks.filter(task=>!completed.has(task.columnId)).sort((a,b)=>{
  const aLate=overdueIds.has(a.id),bLate=overdueIds.has(b.id);if(aLate!==bLate)return aLate?-1:1;
  const date=(a.dueDate??'9999-12-31').localeCompare(b.dueDate??'9999-12-31');if(date)return date;
  const priority={URGENT:0,HIGH:1,MEDIUM:2,LOW:3};return priority[a.priority]-priority[b.priority]||b.updatedAt.localeCompare(a.updatedAt)||a.id.localeCompare(b.id);
 });
 return {total:tasks.length,completed:done.length,pending,overdue,progress:tasks.length?Math.round(done.length*100/tasks.length):null,
  columns:board.columns.map(column=>({...column,count:tasks.filter(task=>task.columnId===column.id).length}))};
}
@Injectable()
export class ProjectOverviewStore {
 readonly context=inject(ProjectContextStore);private readonly kanban=inject(KanbanService);
 private readonly filesApi=inject(FilesApi);private readonly resources=inject(WorkspaceOverviewData);private readonly destroy=inject(DestroyRef);
 readonly key=computed(()=>{const scope=this.context.scope(),actor=this.context.workspace.auth.user()?.id;return scope&&actor?actor+'/'+scope.workspaceId+'/'+scope.projectId:'';});
 private readonly loadedKey=signal('');private readonly boardRecord=signal<Board|null>(null);private readonly fileRows=signal<StoredFile[]>([]);
 private readonly documentRows=signal<OverviewDocument[]>([]);private readonly meetingRows=signal<OverviewMeeting[]>([]);
 readonly now=signal(Date.now());readonly boardLoading=signal(false);readonly filesLoading=signal(false);readonly meetingsLoading=signal(false);
 readonly boardError=signal('');readonly filesError=signal('');readonly documentsError=signal('');readonly meetingsError=signal('');
 readonly board=computed(()=>this.loadedKey()===this.key()?this.boardRecord():null);
 readonly files=computed(()=>this.loadedKey()===this.key()?this.fileRows():[]);
 readonly documents=computed(()=>this.loadedKey()===this.key()?this.documentRows():[]);
 readonly allMeetings=computed(()=>{const project=this.context.project();return this.loadedKey()===this.key()&&project?workspaceMeetings(this.meetingRows(),[project]):[];});
 readonly meetings=computed(()=>{const project=this.context.project();return project?upcomingMeetings(this.allMeetings(),[project],this.now()):[];});
 readonly pastMeetings=computed(()=>{const upcoming=new Set(this.meetings().map(m=>m.id));return this.allMeetings().filter(m=>!upcoming.has(m.id)).sort((a,b)=>(Date.parse(b.startsAt??b.createdAt??'')||0)-(Date.parse(a.startsAt??a.createdAt??'')||0));});
 readonly summary=computed(()=>{const board=this.board();return board?projectTaskSummary(board,this.now()):null;});
 readonly busy=computed(()=>this.boardLoading()||this.filesLoading()||this.meetingsLoading());
 private requests=new Subscription();
 constructor(){this.destroy.onDestroy(()=>this.requests.unsubscribe());}
 load(){
  this.requests.unsubscribe();this.requests=new Subscription();const key=this.key(),scope=this.context.scope(),project=this.context.project(),actor=this.context.workspace.auth.user();
  this.loadedKey.set(key);this.boardRecord.set(null);this.fileRows.set([]);this.documentRows.set([]);this.meetingRows.set([]);
  this.boardError.set('');this.filesError.set('');this.documentsError.set('');this.meetingsError.set('');
  this.boardLoading.set(!!key);this.filesLoading.set(!!key);this.meetingsLoading.set(!!key);
  if(!key||!scope||!project||!actor)return;const current=()=>this.key()===key;
  try{this.documentRows.set(this.resources.documentsIn(actor.id,scope.workspaceId,[project]));}catch{this.documentsError.set('Les brouillons locaux ne peuvent pas être lus.');}
  this.requests.add(this.kanban.board(scope).subscribe({
   next:board=>{
    if(!current())return;this.boardLoading.set(false);
    if(board.workspaceId!==scope.workspaceId||board.projectId!==scope.projectId||board.tasks.some(task=>task.projectId!==scope.projectId||!board.columns.some(column=>column.id===task.columnId))){this.boardError.set('Le tableau reçu ne correspond pas à ce projet.');return;}
    const photo=accountAvatar(actor);
    this.boardRecord.set({...board,people:board.people.map(person=>person.userId===actor.id&&photo?{...person,avatarUrl:photo}:person)});
   },
   error:()=>{if(current()){this.boardLoading.set(false);this.boardError.set('Les tâches et l’équipe sont momentanément indisponibles.');}}
  }));
  this.requests.add(this.filesApi.list().pipe(timeout(15000)).subscribe({
   next:files=>{if(!current())return;this.filesLoading.set(false);if(!Array.isArray(files)){this.filesError.set('Les fichiers ne peuvent pas être lus.');return;}this.fileRows.set([...files].sort((a,b)=>(b.modifiedAt??'').localeCompare(a.modifiedAt??'')||a.originalFilename.localeCompare(b.originalFilename,'fr')));},
   error:()=>{if(current()){this.filesLoading.set(false);this.filesError.set('Le service de fichiers est momentanément indisponible.');}}
  }));
  this.requests.add(this.resources.meetings().subscribe({
   next:meetings=>{if(current()){this.meetingRows.set(workspaceMeetings(meetings,[project]));this.meetingsLoading.set(false);}},
   error:()=>{if(current()){this.meetingsLoading.set(false);this.meetingsError.set('Les réunions sont momentanément indisponibles.');}}
  }));
 }
}
