import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { Subscription } from 'rxjs';
import { Project, ProjectTeamPreview } from '../../projects/models/project.model';
import { WorkspaceMember } from '../models/workspace.model';
import { WorkspaceStore } from './workspace.store';
import { OverviewDocument, OverviewMeeting, upcomingMeetings, workspaceMeetings, WorkspaceOverviewData } from './workspace-overview-data';
@Injectable()
export class WorkspaceOverviewStore {
 readonly workspace=inject(WorkspaceStore);private readonly api=inject(WorkspaceOverviewData);private readonly destroy=inject(DestroyRef);
 readonly key=computed(()=>{const w=this.workspace.current(),actor=this.workspace.auth.user()?.id;return w&&actor?actor+'/'+w.id:'';});
 private readonly loadedKey=signal('');private readonly projectRows=signal<Project[]>([]);private readonly documentRows=signal<OverviewDocument[]>([]);
 private readonly memberRows=signal<WorkspaceMember[]>([]);private readonly meetingRows=signal<OverviewMeeting[]>([]);private readonly previews=signal<Record<string,ProjectTeamPreview>>({});
 readonly now=signal(Date.now());readonly projectsLoading=signal(false);readonly membersLoading=signal(false);readonly meetingsLoading=signal(false);
 readonly projectsError=signal('');readonly documentsError=signal('');readonly membersError=signal('');readonly meetingsError=signal('');
 readonly projects=computed(()=>this.loadedKey()===this.key()?this.projectRows():[]);
 readonly documents=computed(()=>this.loadedKey()===this.key()?this.documentRows():[]);
 readonly members=computed(()=>this.loadedKey()===this.key()?this.memberRows():[]);
 readonly teams=computed(()=>this.loadedKey()===this.key()?this.previews():{});
 readonly meetings=computed(()=>this.loadedKey()===this.key()?upcomingMeetings(this.meetingRows(),this.projects(),this.now()):[]);
 readonly allMeetings=computed(()=>this.loadedKey()===this.key()?workspaceMeetings(this.meetingRows(),this.projects()):[]);
 readonly otherMeetings=computed(()=>{
  const upcoming=new Set(this.meetings().map(meeting=>meeting.id));
  const date=(meeting:OverviewMeeting)=>Date.parse(meeting.startsAt??meeting.createdAt??'')||0;
  return this.allMeetings().filter(meeting=>!upcoming.has(meeting.id)).sort((a,b)=>date(b)-date(a)||a.id.localeCompare(b.id));
 });
 private requests=new Subscription();
 constructor(){this.destroy.onDestroy(()=>this.requests.unsubscribe());}
 load(){
  this.requests.unsubscribe();this.requests=new Subscription();const key=this.key(),workspace=this.workspace.current(),actor=this.workspace.auth.user()?.id;
  this.loadedKey.set(key);this.projectRows.set([]);this.documentRows.set([]);this.memberRows.set([]);this.meetingRows.set([]);this.previews.set({});
  this.projectsError.set('');this.documentsError.set('');this.membersError.set('');this.meetingsError.set('');
  this.projectsLoading.set(!!key);this.membersLoading.set(!!key);this.meetingsLoading.set(!!key);
  if(!key||!workspace||!actor)return;const current=()=>this.key()===key;
  this.requests.add(this.workspace.api.members(workspace.id).subscribe({
   next:rows=>{if(!current())return;const seen=new Set<string>();this.memberRows.set(rows.filter(person=>{if(person.status!=='ACTIVE'||seen.has(person.userId))return false;seen.add(person.userId);return true;}));this.membersLoading.set(false);},
   error:()=>{if(current()){this.membersError.set('Les membres sont momentanément indisponibles.');this.membersLoading.set(false);}}
  }));
  this.requests.add(this.api.projectsIn(workspace.id).subscribe({
   next:page=>{
    if(!current())return;this.projectRows.set(page.projects);this.previews.set(page.teams);this.projectsLoading.set(false);
    try{this.documentRows.set(this.api.documentsIn(actor,workspace.id,page.projects));}catch{this.documentsError.set('Les brouillons de ce navigateur ne peuvent pas être lus.');}
    if(!page.projects.length){this.meetingsLoading.set(false);return;}
    this.requests.add(this.api.meetings().subscribe({next:rows=>{if(current()){this.meetingRows.set(rows);this.meetingsLoading.set(false);}},error:()=>{if(current()){this.meetingsError.set('Les réunions sont momentanément indisponibles.');this.meetingsLoading.set(false);}}}));
   },
   error:error=>{if(current()){this.projectsError.set(error instanceof Error?error.message:'Les projets sont indisponibles.');this.documentsError.set('Les documents seront disponibles après le chargement des projets.');this.meetingsError.set('Chargez les projets pour consulter leurs réunions.');this.projectsLoading.set(false);this.meetingsLoading.set(false);}}
  }));
 }
}
