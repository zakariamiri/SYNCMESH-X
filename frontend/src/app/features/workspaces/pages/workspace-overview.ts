import { Component, computed, effect, ElementRef, inject, signal, untracked, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { timer, map } from 'rxjs';
import { DatePipe } from '@angular/common';
import { Icon } from '../../../shared/icon';
import { ProfileAvatar } from '../../../shared/profile-avatar';
import { WorkspaceDate } from '../components/workspace-date';
import { WorkspaceStore } from '../services/workspace.store';
import { WorkspaceUi } from '../services/workspace-ui';
import { canManage, ROLE_LABELS } from '../models/workspace.model';
import { meetingCountdown, WorkspaceOverviewData } from '../services/workspace-overview-data';
import { WorkspaceOverviewStore } from '../services/workspace-overview.store';
@Component({
 selector:'app-workspace-overview',imports:[RouterLink,DatePipe,Icon,ProfileAvatar,WorkspaceDate],
 providers:[WorkspaceOverviewData,WorkspaceOverviewStore],templateUrl:'./workspace-overview.html',styleUrls:['./workspace-overview-panels.css','./workspace-overview.css','./workspace-overview-motion.css']
})
export class WorkspaceOverview {
 readonly store=inject(WorkspaceStore);readonly ui=inject(WorkspaceUi);readonly dash=inject(WorkspaceOverviewStore);readonly canManage=canManage;readonly roles=ROLE_LABELS;
 private readonly clock=toSignal(timer(0,60000).pipe(map(()=>Date.now())),{initialValue:Date.now()});
 readonly name=computed(()=>{const user=this.store.auth.user(),data=user?.user_metadata??{};const name=data['full_name']??data['name'];return typeof name==='string'?name.trim():user?.email?.split('@')[0]??'';});
 readonly memberCount=computed(()=>!this.dash.membersLoading()&&!this.dash.membersError()?this.dash.members().length:this.store.current()?.memberCount??0);
 readonly nextMeeting=computed(()=>this.dash.meetings()[0]??null);
 readonly meetingSection=viewChild<ElementRef<HTMLElement>>('meetingSection');
 readonly meetingLimit=signal(3);
 constructor(){effect(()=>{this.dash.key();untracked(()=>this.dash.load());});effect(()=>this.dash.now.set(this.clock()));}
 projectName(id:string){return this.dash.projects().find(project=>project.id===id)?.name??'Projet';}
 countdown(startsAt:string|null):string{return meetingCountdown(startsAt,this.dash.now());}
 openMeetings():void{
  const section=this.meetingSection()?.nativeElement;
  if(section){section.scrollIntoView({block:'nearest',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});section.focus({preventScroll:true});}
 }
 meetingState(status:string,startsAt:string|null):string{
  if(['CANCELLED','CANCELED'].includes(status?.toUpperCase()))return 'Annulée';
  if(status==='COMPLETED')return 'Terminée';
  if(!startsAt||!Number.isFinite(Date.parse(startsAt)))return 'Date à préciser';
  return Date.parse(startsAt)<this.dash.now()?'Passée':'À venir';
 }
 showMoreMeetings():void{this.meetingLimit.update(limit=>limit+5);}
 meetingDate(value:string|null,part:'day'|'month'|'time'|'full'='full'){
  if(!value||!Number.isFinite(Date.parse(value)))return '';
  const options:Intl.DateTimeFormatOptions=part==='day'?{day:'2-digit'}:part==='month'?{month:'short'}:part==='time'?{hour:'2-digit',minute:'2-digit'}:{weekday:'short',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'};
  return new Intl.DateTimeFormat('fr-FR',{...options,timeZone:'Africa/Casablanca'}).format(new Date(value));
 }
 provider(value:string){return ({GOOGLE_MEET:'Google Meet',MICROSOFT_TEAMS:'Microsoft Teams',ZOOM:'Zoom'} as Record<string,string>)[value]??value;}
}
