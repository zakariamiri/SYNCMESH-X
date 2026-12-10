import '@angular/compiler';
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { Injector, signal } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom, of, Subject, throwError } from 'rxjs';
import { AuthService } from '../src/app/core/auth/auth.service';
import { ProjectContextStore } from '../src/app/features/projects/services/project-context.store';
import { projectRoutes } from '../src/app/features/projects/project.routes';
import { Board, EMPTY_FILTERS, matchesTask, moveTask, Task } from '../src/app/features/kanban/models/kanban.model';
import { KanbanApiError, KanbanService } from '../src/app/features/kanban/services/kanban.service';
import { KanbanStore } from '../src/app/features/kanban/state/kanban.store';
import { TaskAssigneeSelector } from '../src/app/features/kanban/components/task-assignee-selector';

test('assignee selector allows the native summary click instead of returning false to Angular',()=>{
 const event=new Event('click',{cancelable:true});
 const result=TaskAssigneeSelector.prototype.onSummaryClick.call({disabled:()=>false} as TaskAssigneeSelector,event);
 assert.equal(result,undefined);assert.equal(event.defaultPrevented,false);
});
test('assignee selector prevents opening only when assignment is disabled',()=>{
 const event=new Event('click',{cancelable:true});
 const result=TaskAssigneeSelector.prototype.onSummaryClick.call({disabled:()=>true} as TaskAssigneeSelector,event);
 assert.equal(result,undefined);assert.equal(event.defaultPrevented,true);
});
test('assignee selector retains previous selections when adding and removing several members',()=>{
 const selected=signal(['user-a']),disabled=signal(false);const changes:string[][]=[];
 const selector={disabled,selected,changed:{emit:(ids:string[])=>{changes.push(ids);selected.set(ids);}}} as unknown as TaskAssigneeSelector;
 TaskAssigneeSelector.prototype.toggle.call(selector,'user-b');TaskAssigneeSelector.prototype.toggle.call(selector,'user-a');
 assert.deepEqual(changes,[['user-a','user-b'],['user-b']]);
 disabled.set(true);TaskAssigneeSelector.prototype.toggle.call(selector,'user-c');assert.equal(changes.length,2);
});

const task=(id:string,columnId='todo',position=0):Task=>({id,projectId:'p-a',columnId,title:id,description:'',priority:'MEDIUM',position,dueDate:null,archived:false,createdBy:'user-a',createdAt:'2026-12-08T10:00:00Z',updatedAt:'2026-12-08T10:00:00Z',version:0,assigneeIds:[],labels:[],commentCount:0,canEdit:true,canDelete:false});
const board=():Board=>({id:'board-a',workspaceId:'w-a',projectId:'p-a',name:'Tableau',version:4,columns:[{id:'todo',name:'À faire',color:'#718469',position:0,completed:false},{id:'done',name:'Fini',color:'#315d46',position:1,completed:true}],tasks:[task('first'),task('second','todo',1),task('third','done')],people:[],canCreate:true,canManage:true,canAssign:true});
function harness(){
 const scope=signal({workspaceId:'w-a',projectId:'p-a'}),user=signal({id:'user-a'}),reads:Subject<Board>[]=[],writes:{scope:unknown;method:string;path:string;body:any;reply:Subject<Board>}[]=[],details:Subject<any>[]=[];
 const injector=Injector.create({providers:[KanbanStore,{provide:ProjectContextStore,useValue:{scope,workspace:{auth:{user}}}},{provide:KanbanService,useValue:{board:()=>{const reply=new Subject<Board>();reads.push(reply);return reply;},request:(scope:unknown,method:string,path:string,body:unknown)=>{const reply=new Subject<Board>();writes.push({scope,method,path,body,reply});return reply;},detail:()=>{const reply=new Subject<any>();details.push(reply);return reply;}}}]});
 const store=injector.get(KanbanStore);return{store,scope,user,reads,writes,details,destroy:()=>injector.destroy()};
}
test('Kanban route loads the real feature inside the existing ProjectLayout',async()=>{
 const layout=projectRoutes[0].children?.find(r=>r.path===':projectId');const route=layout?.children?.find(r=>r.path==='kanban');
 assert.ok(route?.loadComponent);assert.equal((await route.loadComponent() as any).name,'KanbanBoard');
});
test('moving a task is immutable and keeps contiguous source and destination order',()=>{
 const original=board();const next=moveTask(original,'first','done',1);
 assert.equal(original.tasks[0].columnId,'todo');assert.deepEqual(next.tasks.filter(t=>t.columnId==='done').sort((a,b)=>a.position-b.position).map(t=>t.id),['third','first']);assert.equal(next.tasks.find(t=>t.id==='second')?.position,0);
 const reordered=moveTask(original,'second','todo',0);assert.equal(reordered.tasks.find(t=>t.id==='second')?.position,0);assert.equal(reordered.tasks.find(t=>t.id==='first')?.position,1);
 assert.equal(moveTask(original,'first','missing',0),original);assert.equal(moveTask(original,'first','done',99),original);
});
test('filters combine title, assignee, priority, archived state and real completion columns',()=>{
 const b=board(),t={...task('API'),assigneeIds:['user-a'],priority:'URGENT' as const,dueDate:'2026-12-07'};
 const filters={...EMPTY_FILTERS,search:'api',mine:true,priority:'URGENT',due:'OVERDUE'};
 assert.equal(matchesTask(t,filters,'user-a',b.columns,new Date(2026,11,8)),true);
 assert.equal(matchesTask({...t,columnId:'done'},filters,'user-a',b.columns,new Date(2026,11,8)),false);
 assert.equal(matchesTask(t,filters,'user-b',b.columns,new Date(2026,11,8)),false);
 assert.equal(matchesTask({...t,archived:true},filters,'user-a',b.columns),false);
 assert.equal(matchesTask({...t,dueDate:'2026-12-10'},{...EMPTY_FILTERS,due:'SOON'},'user-a',b.columns,new Date(2026,11,8)),true);
});
test('network failure rolls back optimistic movement without losing the previous board',()=>{
 const f=harness();try{f.store.open();f.reads[0].next(board());f.store.move('first','done',1);assert.equal(f.store.board()?.tasks[0].columnId,'done');assert.equal(f.writes[0].body.boardVersion,4);assert.equal(f.writes[0].body.version,0);
 f.writes[0].reply.error(new KanbanApiError('Réseau indisponible',0));assert.equal(f.store.board()?.tasks[0].columnId,'todo');assert.equal(f.store.busy(),false);assert.match(f.store.error(),/Réseau/);}finally{f.destroy();}
});
test('server response confirms drag order and duplicate submissions are blocked',()=>{
 const f=harness();try{f.store.open();f.reads[0].next(board());f.store.move('second','todo',0);f.store.move('first','done',0);assert.equal(f.writes.length,1);
 f.writes[0].reply.next({...moveTask(board(),'second','todo',0),version:5});assert.equal(f.store.board()?.version,5);assert.equal(f.store.board()?.tasks.find(t=>t.id==='second')?.position,0);assert.equal(f.store.busy(),false);}finally{f.destroy();}
});
test('filtering disables drag persistence so hidden tasks cannot lose their order',()=>{
 const f=harness();try{f.store.open();f.reads[0].next(board());f.store.changeFilter('search','first');f.store.move('first','done',0);assert.equal(f.writes.length,0);f.store.resetFilters();f.store.move('first','done',0);assert.equal(f.writes.length,1);}finally{f.destroy();}
});
test('conflicts refresh authoritative data and preserve a useful reapply message',()=>{
 const f=harness();try{f.store.open();f.reads[0].next(board());f.store.move('first','done',0);f.writes[0].reply.error(new KanbanApiError('Conflit',409));assert.equal(f.reads.length,2);
 f.reads[1].next({...board(),version:6});assert.equal(f.store.board()?.version,6);assert.match(f.store.error(),/saisies sont conservées/);}finally{f.destroy();}
});
test('changing workspace or project immediately hides the old board and ignores late responses',()=>{
 const f=harness();try{f.store.open();f.reads[0].next(board());f.store.move('first','done',0);f.scope.set({workspaceId:'w-b',projectId:'p-b'});assert.equal(f.store.board(),null);f.store.open();f.writes[0].reply.next(board());assert.equal(f.store.board(),null);
 f.reads[1].next({...board(),workspaceId:'w-b',projectId:'p-b',tasks:[]});assert.equal(f.store.board()?.projectId,'p-b');assert.deepEqual(f.store.board()?.tasks,[]);}finally{f.destroy();}
});
test('responses with an incorrect workspace scope never populate the board',()=>{
 const f=harness();try{f.store.open();f.reads[0].next({...board(),workspaceId:'foreign'});assert.equal(f.store.board(),null);assert.match(f.store.error(),/projet sélectionné/);}finally{f.destroy();}
});
test('changing account prevents pending writes from exposing the previous account board',()=>{
 const f=harness();try{f.store.open();f.reads[0].next(board());f.store.command('POST','/tasks',{title:'Test'});f.user.set({id:'user-b'});f.writes[0].reply.next(board());assert.equal(f.store.board(),null);assert.equal(f.store.detail(),null);}finally{f.destroy();}
});
test('Kanban associates the current Google photo with its user id only',()=>{
 const f=harness();try{
  f.user.update(user=>({...user,user_metadata:{picture:'https://lh3.googleusercontent.com/actor-photo'}}));
  f.store.open();f.reads[0].next({...board(),people:[{userId:'user-a',displayName:'Actor',email:'a@example.test',role:'MEMBER',avatarUrl:null},{userId:'user-b',displayName:'Other',email:'b@example.test',role:'MEMBER',avatarUrl:'https://lh3.googleusercontent.com/other-photo'}]});
  assert.equal(f.store.board()?.people[0].avatarUrl,'https://lh3.googleusercontent.com/actor-photo');
  assert.equal(f.store.board()?.people[1].avatarUrl,'https://lh3.googleusercontent.com/other-photo');
 }finally{f.destroy();}
});
test('task detail replies are rejected after the selected task changes',()=>{
 const f=harness();try{f.store.open();f.reads[0].next(board());f.store.openTask('first');f.store.openTask('second');f.details[0].next({task:task('first')});assert.equal(f.store.detail(),null);const details={task:task('second'),comments:{content:[],number:0,size:30,totalElements:0,totalPages:0},activities:{content:[],number:0,size:30,totalElements:0,totalPages:0}};f.details[1].next(details);assert.equal(f.store.detail()?.task.id,'second');}finally{f.destroy();}
});
test('API requests use the Gateway project route, bearer and safe errors',async()=>{
 const calls:any[]=[];let failure:unknown;const injector=Injector.create({providers:[KanbanService,{provide:AuthService,useValue:{accessToken:async()=>'test-bearer',apiBaseUrl:()=>''}},{provide:HttpClient,useValue:{request:(method:string,url:string,options:unknown)=>{calls.push({method,url,options});return failure?throwError(()=>failure):of(board());}}}]});
 try{const api=injector.get(KanbanService);await firstValueFrom(api.board({workspaceId:'w-a',projectId:'p-a'}));assert.equal(calls[0].url,'/api/workspaces/w-a/projects/p-a/kanban');assert.equal(calls[0].options.headers.Authorization,'Bearer test-bearer');
 failure=new HttpErrorResponse({status:503,error:{detail:'private database password'}});await assert.rejects(firstValueFrom(api.board({workspaceId:'w-a',projectId:'p-a'})),error=>error instanceof KanbanApiError&&!error.message.includes('password'));
 failure=new HttpErrorResponse({status:403,error:{detail:'Projet interdit'}});await assert.rejects(firstValueFrom(api.board({workspaceId:'w-a',projectId:'p-a'})),error=>error instanceof KanbanApiError&&error.status===403&&error.message==='Projet interdit');
 }finally{injector.destroy();}
});
