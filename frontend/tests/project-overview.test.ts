import '@angular/compiler';
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { Injector, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { firstValueFrom, of, Subject } from 'rxjs';
import { AuthService } from '../src/app/core/auth/auth.service';
import { ProjectContextStore } from '../src/app/features/projects/services/project-context.store';
import { ProjectOverviewStore, projectTaskSummary } from '../src/app/features/projects/services/project-overview.store';
import { Board, Task } from '../src/app/features/kanban/models/kanban.model';
import { KanbanService } from '../src/app/features/kanban/services/kanban.service';
import { FilesApi } from '../src/app/features/files/files-api';
import { WorkspaceOverviewData } from '../src/app/features/workspaces/services/workspace-overview-data';
const task=(id:string,columnId='todo',extra:Partial<Task>={}):Task=>({id,projectId:'p-a',columnId,title:id,description:'',priority:'MEDIUM',position:0,dueDate:null,archived:false,createdBy:'actor',createdAt:'2026-12-09T09:00:00Z',updatedAt:'2026-12-09T09:00:00Z',version:0,assigneeIds:[],labels:[],commentCount:0,canEdit:true,canDelete:false,...extra});
const board=():Board=>({id:'b-a',workspaceId:'w-a',projectId:'p-a',name:'Tableau',version:0,columns:[{id:'todo',name:'À préparer',color:'#777777',position:0,completed:false},{id:'done',name:'Validé',color:'#285842',position:1,completed:true}],tasks:[task('one'),task('two','done'),task('archived','done',{archived:true})],people:[],canCreate:true,canManage:true,canAssign:true});
test('project progress derives from actual active tasks and custom completion columns',()=>{
 const summary=projectTaskSummary(board(),Date.parse('2026-12-09T10:00:00Z'));
 assert.equal(summary.total,2);assert.equal(summary.completed,1);assert.equal(summary.progress,50);assert.deepEqual(summary.columns.map(c=>c.count),[1,1]);assert.deepEqual(summary.pending.map(t=>t.id),['one']);
 assert.equal(projectTaskSummary({...board(),tasks:[]},Date.now()).progress,null);
});
test('project priorities place overdue tasks first without marking completed tasks late',()=>{
 const source={...board(),tasks:[task('undated'),task('urgent','todo',{dueDate:'2026-12-10',priority:'URGENT'}),task('normal','todo',{dueDate:'2026-12-10'}),task('late','todo',{dueDate:'2026-12-08'}),task('finished','done',{dueDate:'2026-12-01'})]};
 const summary=projectTaskSummary(source,Date.parse('2026-12-09T10:00:00Z'));
 assert.deepEqual(summary.overdue.map(t=>t.id),['late']);assert.deepEqual(summary.pending.map(t=>t.id),['late','urgent','normal','undated']);
});
function fixture(badDocuments=false){
 const scope=signal<any>({workspaceId:'w-a',projectId:'p-a'}),project=signal<any>({id:'p-a',workspaceId:'w-a',name:'Project',status:'ACTIVE'}),user=signal<any>({id:'actor'});
 const boards:Subject<Board>[]=[],files:Subject<any>[]=[],meetings:Subject<any>[]=[],draftScopes:any[]=[];
 const injector=Injector.create({providers:[ProjectOverviewStore,
 {provide:ProjectContextStore,useValue:{scope,project,workspace:{auth:{user}}}},
 {provide:KanbanService,useValue:{board:(s:any)=>{const reply=new Subject<Board>();boards.push(reply);return reply;}}},
 {provide:FilesApi,useValue:{list:()=>{const reply=new Subject<any>();files.push(reply);return reply;}}},
 {provide:WorkspaceOverviewData,useValue:{documentsIn:(actor:string,wid:string,projects:any[])=>{draftScopes.push({actor,wid,projects});if(badDocuments)throw Error('Storage corrupted');return [{id:'d-a',title:'Doc',projectId:projects[0].id}];},meetings:()=>{const reply=new Subject<any>();meetings.push(reply);return reply;}}}]});
 return{store:injector.get(ProjectOverviewStore),scope,project,user,boards,files,meetings,draftScopes,destroy:()=>injector.destroy()};
}
test('project overview reads the connected account documents only in the selected scope',()=>{
 const f=fixture();try{f.store.load();assert.equal(f.draftScopes[0].actor,'actor');assert.equal(f.draftScopes[0].wid,'w-a');assert.deepEqual(f.draftScopes[0].projects.map((p:any)=>p.id),['p-a']);assert.equal(f.store.documents().length,1);}finally{f.destroy();}
});
test('unavailable file service leaves real task and meeting data usable',()=>{
 const f=fixture();try{f.store.now.set(Date.parse('2026-12-09T10:00:00Z'));f.store.load();f.boards[0].next(board());f.files[0].error(Error('Offline'));
 f.meetings[0].next([{id:'m',projectId:'p-a',title:'Next',status:'CREATED',provider:'GOOGLE_MEET',startsAt:'2026-12-10T10:00:00Z'}]);
 assert.equal(f.store.summary()?.total,2);assert.equal(f.store.meetings().length,1);assert.match(f.store.filesError(),/indisponible/);assert.equal(f.store.documents().length,1);assert.equal(f.store.busy(),false);}finally{f.destroy();}
});
test('overview rejects a board, task or column from another project',()=>{
 const f=fixture();try{f.store.load();f.boards[0].next({...board(),projectId:'p-secret'});assert.equal(f.store.board(),null);assert.match(f.store.boardError(),/ne correspond pas/);
 f.store.load();f.boards[1].next({...board(),tasks:[task('foreign','todo',{projectId:'p-secret'})]});assert.equal(f.store.board(),null);
 f.store.load();f.boards[2].next({...board(),tasks:[task('foreign-column','unknown')]});assert.equal(f.store.board(),null);}finally{f.destroy();}
});
test('project changes hide previous resources immediately and ignore late results',()=>{
 const f=fixture();try{f.store.load();f.boards[0].next(board());f.files[0].next([{id:'f-a',originalFilename:'Private A',size:12}]);
 f.scope.set({workspaceId:'w-b',projectId:'p-b'});f.project.set({id:'p-b',workspaceId:'w-b'});assert.equal(f.store.board(),null);assert.deepEqual(f.store.files(),[]);assert.deepEqual(f.store.documents(),[]);
 f.store.load();f.meetings[0].next([{id:'private',projectId:'p-a',title:'Secret',startsAt:'2030-01-01T12:00:00Z'}]);assert.deepEqual(f.store.allMeetings(),[]);
 f.boards[1].next({...board(),workspaceId:'w-b',projectId:'p-b',tasks:[]});assert.equal(f.store.summary()?.total,0);}finally{f.destroy();}
});
test('meetings from other projects never enter the project count or nearest meeting',()=>{
 const f=fixture();try{f.store.now.set(Date.parse('2026-12-09T10:00:00Z'));f.store.load();f.meetings[0].next([
 {id:'foreign',projectId:'p-b',title:'Foreign',startsAt:'2026-12-09T11:00:00Z',status:'CREATED'},
 {id:'own',projectId:'p-a',title:'Own',startsAt:'2026-12-10T10:00:00Z',status:'CREATED'},
 {id:'past',projectId:'p-a',title:'Past',startsAt:'2026-12-08T10:00:00Z',status:'CREATED'}]);
 assert.equal(f.store.allMeetings().length,2);assert.equal(f.store.meetings()[0].id,'own');assert.equal(f.store.pastMeetings()[0].id,'past');}finally{f.destroy();}
});
test('Google photo belongs only to its matching member id',()=>{
 const f=fixture();try{f.user.set({id:'actor',user_metadata:{picture:'https://lh3.googleusercontent.com/actor'}});f.store.load();f.boards[0].next({...board(),people:[{userId:'actor',displayName:'Actor',email:'a@example.test',role:'MEMBER'},{userId:'other',displayName:'Other',email:'b@example.test',role:'MEMBER',avatarUrl:'https://lh3.googleusercontent.com/other'}]});
 assert.equal(f.store.board()?.people[0].avatarUrl,'https://lh3.googleusercontent.com/actor');assert.equal(f.store.board()?.people[1].avatarUrl,'https://lh3.googleusercontent.com/other');}finally{f.destroy();}
});
test('account changes hide every cached resource',()=>{
 const f=fixture();try{f.store.load();f.boards[0].next(board());f.files[0].next([{id:'file',originalFilename:'Own',size:1}]);f.user.set({id:'other'});
 assert.equal(f.store.board(),null);assert.deepEqual(f.store.files(),[]);assert.deepEqual(f.store.documents(),[]);assert.deepEqual(f.store.allMeetings(),[]);}finally{f.destroy();}
});
test('corrupt local documents do not block the other modules',()=>{
 const f=fixture(true);try{f.store.load();f.boards[0].next(board());assert.match(f.store.documentsError(),/ne peuvent pas être lus/);assert.equal(f.store.summary()?.completed,1);}finally{f.destroy();}
});
test('project files use the existing scoped endpoint with bearer authentication',async()=>{
 const calls:any[]=[];const route={snapshot:{pathFromRoot:[{paramMap:convertToParamMap({workspaceId:'w-a'})},{paramMap:convertToParamMap({projectId:'p-a'})}]}};
 const injector=Injector.create({providers:[FilesApi,{provide:ActivatedRoute,useValue:route},{provide:AuthService,useValue:{accessToken:async()=>'test-bearer'}},{provide:HttpClient,useValue:{get:(url:string,options:any)=>{calls.push({url,options});return of([]);}}}]});
 try{const api=injector.get(FilesApi);await firstValueFrom(api.list());assert.equal(calls[0].url,'/api/files/projects/w-a/p-a');assert.equal(calls[0].options.headers.get('Authorization'),'Bearer test-bearer');
 route.snapshot.pathFromRoot[1].paramMap=convertToParamMap({projectId:'p-b'});await firstValueFrom(api.list());assert.equal(calls[1].url,'/api/files/projects/w-a/p-b');}finally{injector.destroy();}
});
