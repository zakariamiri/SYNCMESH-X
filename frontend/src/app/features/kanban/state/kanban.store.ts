import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { Observable, Subscription } from 'rxjs';
import { ProjectContextStore } from '../../projects/services/project-context.store';
import { Board, EMPTY_FILTERS, KanbanFilters, matchesTask, moveTask, TaskDetail } from '../models/kanban.model';
import { KanbanApiError, KanbanService } from '../services/kanban.service';
import { accountAvatar } from '../../../shared/profile-avatar';
@Injectable()
export class KanbanStore {
 readonly context=inject(ProjectContextStore);private readonly api=inject(KanbanService);private readonly destroy=inject(DestroyRef);
 private readonly record=signal<Board|null>(null);private readonly loadedKey=signal('');readonly scopeKey=computed(()=>{const scope=this.context.scope();return scope?this.context.workspace.auth.user()?.id+'/'+scope.workspaceId+'/'+scope.projectId:'';});
 readonly board=computed(()=>this.loadedKey()===this.scopeKey()?this.record():null);
 readonly loading=signal(false);readonly busy=signal(false);readonly error=signal('');readonly notice=signal('');readonly filters=signal<KanbanFilters>({...EMPTY_FILTERS});
 readonly selectedId=signal('');readonly detail=signal<TaskDetail|null>(null);readonly detailLoading=signal(false);readonly detailError=signal('');
 readonly selectedTask=computed(()=>this.board()?.tasks.find(task=>task.id===this.selectedId())??null);
 readonly visibleTasks=computed(()=>{const board=this.board();return board?.tasks.filter(t=>matchesTask(t,this.filters(),this.actor(),board.columns))??[];});
 readonly filtered=computed(()=>{const f=this.filters();return !!(f.search||f.assignee||f.priority||f.due||f.mine||f.archived);});
 readonly actor=computed(()=>this.context.workspace.auth.user()?.id??'');
 private requests:Subscription[]=[];private read?:Subscription;private detailRead?:Subscription;private sequence=0;
 constructor(){this.destroy.onDestroy(()=>this.cancel());}
 private cancel(){this.sequence++;this.read?.unsubscribe();this.detailRead?.unsubscribe();this.requests.forEach(s=>s.unsubscribe());this.requests=[];}
 open(){this.cancel();this.record.set(null);this.loadedKey.set('');this.selectedId.set('');this.detail.set(null);this.filters.set({...EMPTY_FILTERS});this.busy.set(false);this.notice.set('');this.error.set('');this.reload();}
 reload(keepError=false){
  const scope=this.context.scope(),key=this.scopeKey();this.read?.unsubscribe();const sequence=++this.sequence;
  if(!scope||!this.actor()){this.record.set(null);return;}
  this.loading.set(true);if(!keepError)this.error.set('');
  this.read=this.api.board(scope).subscribe({next:board=>{if(key!==this.scopeKey()||sequence!==this.sequence)return;this.accept(board,key);this.loading.set(false);if(this.selectedId())this.loadDetail();},error:error=>{if(key!==this.scopeKey()||sequence!==this.sequence)return;this.loading.set(false);this.error.set(error.message);if(error.status===401||error.status===403||error.status===404)this.record.set(null);}});
 }
 private accept(board:Board,key:string):boolean{
  const scope=this.context.scope();if(key!==this.scopeKey()||board.workspaceId!==scope?.workspaceId||board.projectId!==scope?.projectId){this.error.set('Le tableau reçu ne correspond pas au projet sélectionné.');return false;}
  const account=this.context.workspace.auth.user(),photo=accountAvatar(account);
  const people=board.people.map(person=>person.userId===account?.id&&photo?{...person,avatarUrl:photo}:person);
  this.record.set({...board,people});this.loadedKey.set(key);return true;
 }
 changeFilter<K extends keyof KanbanFilters>(key:K,value:KanbanFilters[K]){this.filters.update(f=>({...f,[key]:value}));}
 resetFilters(){this.filters.set({...EMPTY_FILTERS});}
 command(method:string,path:string,input:Record<string,unknown>,success?:()=>void,optimistic?:Board){
  const board=this.board(),scope=this.context.scope(),key=this.scopeKey();if(!board||!scope||this.busy()||this.loading())return;
  this.busy.set(true);this.error.set('');this.notice.set('');if(optimistic)this.record.set(optimistic);
  const request=this.api.request<Board>(scope,method,path,{...input,boardVersion:board.version}).subscribe({
   next:result=>{if(key!==this.scopeKey())return;this.busy.set(false);if(!this.accept(result,key))return;this.notice.set('Modification enregistrée.');success?.();if(this.selectedId())this.loadDetail();},
   error:error=>{if(key!==this.scopeKey())return;this.busy.set(false);if(optimistic)this.record.set(board);this.error.set(error.message);if(error instanceof KanbanApiError&&error.status===409){this.error.set(error.message+' Vos saisies sont conservées. Vérifiez le tableau actualisé avant de réessayer.');this.reload(true);}else if([401,403,404].includes(error.status))this.reload(true);}
  });this.requests.push(request);
 }
 move(taskId:string,columnId:string,position:number){
  const board=this.board(),task=board?.tasks.find(t=>t.id===taskId);if(!board||!task||this.filtered()||!task.canEdit)return;
  this.command('PATCH','/tasks/'+encodeURIComponent(taskId)+'/move',{columnId,position,version:task.version},undefined,moveTask(board,taskId,columnId,position));
 }
 openTask(id:string){if(!this.board()?.tasks.some(t=>t.id===id))return;this.selectedId.set(id);this.detail.set(null);this.loadDetail();}
 closeTask(){if(this.busy())return;this.detailRead?.unsubscribe();this.selectedId.set('');this.detail.set(null);}
 loadDetail(){
  const scope=this.context.scope(),key=this.scopeKey(),id=this.selectedId();if(!scope||!id)return;
  this.detailRead?.unsubscribe();this.detailLoading.set(true);this.detailError.set('');
  this.detailRead=this.api.detail(scope,id).subscribe({next:detail=>{if(key!==this.scopeKey()||id!==this.selectedId())return;if(detail.task.id!==id||detail.task.projectId!==scope.projectId){this.detailError.set('Tâche reçue dans un autre projet.');this.detailLoading.set(false);return;}this.detail.set(detail);this.detailLoading.set(false);},error:error=>{if(key===this.scopeKey()&&id===this.selectedId()){this.detailLoading.set(false);this.detailError.set(error.message);}}});
 }
 more(kind:'comments'|'activities'){
  const scope=this.context.scope(),key=this.scopeKey(),id=this.selectedId(),detail=this.detail();if(!scope||!detail||this.detailLoading())return;
  const current=detail[kind];if(current.number+1>=current.totalPages)return;this.detailLoading.set(true);
  const stream:Observable<any>=kind==='comments'?this.api.comments(scope,id,current.number+1):this.api.activities(scope,id,current.number+1);
  this.detailRead=stream.subscribe({next:page=>{if(key!==this.scopeKey()||id!==this.selectedId())return;this.detail.update(value=>value?{...value,[kind]:{...page,content:[...value[kind].content,...page.content]}}:value);this.detailLoading.set(false);},error:error=>{if(key===this.scopeKey()&&id===this.selectedId()){this.detailError.set(error.message);this.detailLoading.set(false);}}});
 }
}
