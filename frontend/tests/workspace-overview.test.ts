import '@angular/compiler';
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { Injector, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom, of, Subject, throwError } from 'rxjs';
import { AuthService } from '../src/app/core/auth/auth.service';
import { DocumentDrafts } from '../src/app/core/documents/document-drafts';
import { ProjectService } from '../src/app/features/projects/services/project.service';
import { Project } from '../src/app/features/projects/models/project.model';
import { WorkspaceStore } from '../src/app/features/workspaces/services/workspace.store';
import { meetingCountdown, WorkspaceOverviewData, upcomingMeetings, workspaceMeetings } from '../src/app/features/workspaces/services/workspace-overview-data';
import { WorkspaceOverviewStore } from '../src/app/features/workspaces/services/workspace-overview.store';
const project=(id='p-a',workspaceId='w-a')=>({id,workspaceId,name:id,status:'ACTIVE',updatedAt:'2026-12-09T09:00:00Z'}) as Project;
const meeting=(id:string,startsAt:string,extra:Record<string,unknown>={})=>({id,projectId:'p-a',title:id,provider:'GOOGLE_MEET',status:'CREATED',startsAt,...extra});
function dataFixture(pages:any[],drafts=(actor:string,scope:any)=>[],failure=false){
 const calls:any[]=[];const injector=Injector.create({providers:[WorkspaceOverviewData,
 {provide:ProjectService,useValue:{list:(id:string,query:any)=>{calls.push({id,query});return failure?throwError(()=>new Error('Projet inaccessible')):of(pages[query.page??0]);}}},
 {provide:DocumentDrafts,useValue:{read:drafts}},{provide:HttpClient,useValue:{get:(url:string,options:any)=>{calls.push({url,options});return of([]);}}},
 {provide:AuthService,useValue:{accessToken:async()=>'test-token',apiBaseUrl:()=>''}}]});
 return{api:injector.get(WorkspaceOverviewData),calls,destroy:()=>injector.destroy()};
}
test('overview collects all project pages before computing counts',async()=>{
 const first=Array.from({length:100},(_,i)=>project('p-'+i)),second=project('p-100');
 const f=dataFixture([{content:first,number:0,totalPages:2,totalElements:101,teams:{}},{content:[second],number:1,totalPages:2,totalElements:101,teams:{}}]);
 try{const result=await firstValueFrom(f.api.projectsIn('w-a'));assert.equal(result.projects.length,101);assert.equal(result.total,101);assert.deepEqual(f.calls.map(c=>c.query.page??0),[0,1]);}finally{f.destroy();}
});
test('overview rejects project pages from a different workspace',async()=>{
 const f=dataFixture([{content:[project('foreign','w-b')],number:0,totalPages:1,totalElements:1,teams:{}}]);
 try{await assert.rejects(firstValueFrom(f.api.projectsIn('w-a')),/cet espace/);}finally{f.destroy();}
});
test('overview rejects incomplete counts when projects change while paginating',async()=>{
 const f=dataFixture([{content:[project()],number:0,totalPages:1,totalElements:2,teams:{}}]);
 try{await assert.rejects(firstValueFrom(f.api.projectsIn('w-a')),/ont changé/);}finally{f.destroy();}
});
test('document overview reads only the connected account and authorized project scopes',()=>{
 const scopes:any[]=[];const f=dataFixture([],((actor:string,scope:any)=>{scopes.push({actor,...scope});return [{id:'draft',title:'Document '+scope.projectId,content:'Contenu'}];}) as any);
 try{const result=f.api.documentsIn('user-a','w-a',[project('p-a'),project('p-b')]);assert.equal(result.length,2);assert.deepEqual(scopes,[{actor:'user-a',workspaceId:'w-a',projectId:'p-a'},{actor:'user-a',workspaceId:'w-a',projectId:'p-b'}]);assert.equal(result[1].projectName,'p-b');}finally{f.destroy();}
});
test('upcoming meetings filter unauthorized, past, cancelled, invalid and duplicate rows and sort instants',()=>{
 const rows=[meeting('later','2026-12-09T13:00:00+01:00'),meeting('first','2026-12-09T10:30:00Z'),meeting('past','2026-12-09T09:59:00Z'),meeting('cancel','2026-12-09T11:00:00Z',{status:'CANCELLED'}),meeting('done','2026-12-09T11:00:00Z',{status:'COMPLETED'}),meeting('other','2026-12-09T11:00:00Z',{projectId:'p-secret'}),meeting('invalid','invalid'),meeting('first','2026-12-09T10:30:00Z')];
 assert.deepEqual(upcomingMeetings(rows,[project()],Date.parse('2026-12-09T10:00:00Z')).map(m=>m.id),['first','later']);
});
test('meeting requests reuse the authenticated Gateway route',async()=>{
 const f=dataFixture([]);try{await firstValueFrom(f.api.meetings());const request=f.calls[0];assert.equal(request.url,'/api/meetings');assert.equal(request.options.headers.Authorization,'Bearer test-token');}finally{f.destroy();}
});
function storeFixture(badDrafts=false){
 const current=signal<any>({id:'w-a',memberCount:2}),user=signal<any>({id:'user-a'});const projects:Subject<any>[]=[],members:Subject<any>[]=[],meetings:Subject<any>[]=[];
 const injector=Injector.create({providers:[WorkspaceOverviewStore,
 {provide:WorkspaceStore,useValue:{current,auth:{user},api:{members:()=>{const s=new Subject<any>();members.push(s);return s;}}}},
 {provide:WorkspaceOverviewData,useValue:{projectsIn:()=>{const s=new Subject<any>();projects.push(s);return s;},documentsIn:()=>{if(badDrafts)throw new Error('Invalid local storage');return [{id:'draft',projectId:'p-a',projectName:'p-a',title:'Document',excerpt:''}];},meetings:()=>{const s=new Subject<any>();meetings.push(s);return s;}}}]});
 return{store:injector.get(WorkspaceOverviewStore),current,user,projects,members,meetings,destroy:()=>injector.destroy()};
}
test('meeting failure does not erase project, document or member data',()=>{
 const f=storeFixture();try{f.store.load();f.projects[0].next({projects:[project()],teams:{},total:1});f.members[0].next([{userId:'a',displayName:'A',status:'ACTIVE'}]);f.meetings[0].error(new Error('Unavailable'));
 assert.equal(f.store.projects().length,1);assert.equal(f.store.documents().length,1);assert.equal(f.store.members().length,1);assert.match(f.store.meetingsError(),/indisponibles/);assert.equal(f.store.meetingsLoading(),false);}finally{f.destroy();}
});
test('workspace changes immediately hide old data and ignore late meetings',()=>{
 const f=storeFixture();try{f.store.load();f.projects[0].next({projects:[project()],teams:{},total:1});f.current.set({id:'w-b',memberCount:0});assert.deepEqual(f.store.projects(),[]);assert.deepEqual(f.store.documents(),[]);
 f.store.load();f.meetings[0].next([meeting('secret','2030-01-01T10:00:00Z')]);assert.deepEqual(f.store.meetings(),[]);f.projects[1].next({projects:[],teams:{},total:0});assert.equal(f.store.meetingsLoading(),false);}finally{f.destroy();}
});
test('account change prevents old responses from populating the overview',()=>{
 const f=storeFixture();try{f.store.load();f.user.set({id:'user-b'});f.projects[0].next({projects:[project()],teams:{},total:1});f.members[0].next([{userId:'private',status:'ACTIVE'}]);assert.deepEqual(f.store.projects(),[]);assert.deepEqual(f.store.members(),[]);}finally{f.destroy();}
});
test('corrupt browser drafts show an unavailable state without inventing a document count',()=>{
 const f=storeFixture(true);try{f.store.load();f.projects[0].next({projects:[project()],teams:{},total:1});assert.match(f.store.documentsError(),/ne peuvent pas être lus/);assert.deepEqual(f.store.documents(),[]);assert.equal(f.store.projects().length,1);}finally{f.destroy();}
});
test('clock changes remove meetings that have already started',()=>{
 const f=storeFixture();try{f.store.now.set(Date.parse('2026-12-09T10:00:00Z'));f.store.load();f.projects[0].next({projects:[project()],teams:{},total:1});f.meetings[0].next([meeting('one','2026-12-09T10:30:00Z'),meeting('two','2026-12-09T11:00:00Z')]);
 assert.equal(f.store.meetings()[0].id,'one');f.store.now.set(Date.parse('2026-12-09T10:45:00Z'));assert.equal(f.store.meetings()[0].id,'two');}finally{f.destroy();}
});
test('existing past meetings remain accessible without being presented as upcoming',()=>{
 const f=storeFixture();try{
  f.store.now.set(Date.parse('2026-12-09T12:00:00Z'));f.store.load();f.projects[0].next({projects:[project()],teams:{},total:1});
  f.meetings[0].next([meeting('older','2026-12-07T10:00:00Z'),meeting('recent','2026-12-08T11:00:00Z'),meeting('secret','2026-12-08T12:00:00Z',{projectId:'foreign'})]);
  assert.equal(f.store.allMeetings().length,2);assert.deepEqual(f.store.meetings(),[]);
  assert.deepEqual(f.store.otherMeetings().map(m=>m.id),['recent','older']);
  f.current.set({id:'w-b',memberCount:0});assert.deepEqual(f.store.allMeetings(),[]);assert.deepEqual(f.store.otherMeetings(),[]);
 }finally{f.destroy();}
});
test('all meetings retains undated and cancelled records only within authorized projects',()=>{
 const rows=[meeting('undated',''),meeting('cancelled','2030-01-01T10:00:00Z',{status:'CANCELLED'}),meeting('foreign','2030-01-01T10:00:00Z',{projectId:'foreign'}),meeting('undated','')];
 assert.deepEqual(workspaceMeetings(rows,[project()]).map(m=>m.id),['undated','cancelled']);
 assert.deepEqual(upcomingMeetings(rows,[project()],Date.parse('2026-12-09T00:00:00Z')),[]);
});
test('nearest meeting countdown uses Casablanca calendar days and never shows negative days',()=>{
 const now=Date.parse('2026-12-09T10:00:00+01:00');
 assert.equal(meetingCountdown('2026-12-09T16:00:00+01:00',now),'Aujourd’hui');
 assert.equal(meetingCountdown('2026-12-10T09:00:00+01:00',now),'Demain');
 assert.equal(meetingCountdown('2026-12-12T14:30:00+01:00',now),'Dans 3 jours');
 assert.equal(meetingCountdown('2026-12-08T14:30:00+01:00',now),'Déjà commencée');
 assert.equal(meetingCountdown(null,now),'Date à préciser');
});
test('remaining calendar days respect local midnight rather than 24-hour rounding',()=>{
 assert.equal(meetingCountdown('2026-12-10T00:05:00+01:00',Date.parse('2026-12-09T23:55:00+01:00')),'Demain');
});
