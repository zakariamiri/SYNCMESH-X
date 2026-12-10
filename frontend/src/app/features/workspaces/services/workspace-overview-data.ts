import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { defer, EMPTY, expand, map, reduce, switchMap, timeout } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { DocumentDrafts } from '../../../core/documents/document-drafts';
import { Project, ProjectPage, ProjectTeamPreview } from '../../projects/models/project.model';
import { ProjectService } from '../../projects/services/project.service';

export interface OverviewProjects { projects:Project[]; teams:Record<string,ProjectTeamPreview>; total:number; }
export interface OverviewDocument { id:string; title:string; excerpt:string; projectId:string; projectName:string; }
export interface OverviewMeeting { id:string; projectId:string; title:string; provider:string; status:string; startsAt:string|null; endsAt?:string|null; createdAt?:string; }
export function meetingCountdown(startsAt:string|null,now:number):string {
 const start=Date.parse(startsAt??'');if(!Number.isFinite(start))return 'Date à préciser';
 if(start<now)return 'Déjà commencée';
 const formatter=new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Casablanca',year:'numeric',month:'2-digit',day:'2-digit'});
 const calendarDay=(time:number)=>{const parts=Object.fromEntries(formatter.formatToParts(new Date(time)).map(part=>[part.type,part.value]));return Date.UTC(Number(parts['year']),Number(parts['month'])-1,Number(parts['day']));};
 const days=Math.round((calendarDay(start)-calendarDay(now))/86400000);
 return days===0?'Aujourd’hui':days===1?'Demain':'Dans '+days+' jours';
}
export function workspaceMeetings(rows:OverviewMeeting[],projects:Project[]):OverviewMeeting[] {
 const allowed=new Set(projects.map(p=>p.id)),seen=new Set<string>();
 return rows.filter(row=>{
  if(!row||typeof row.id!=='string'||typeof row.title!=='string'||!allowed.has(row.projectId)||seen.has(row.id))return false;
  seen.add(row.id);return true;
 });
}
export function upcomingMeetings(rows:OverviewMeeting[],projects:Project[],now:number):OverviewMeeting[] {
 return workspaceMeetings(rows,projects).filter(row=>{
  const start=Date.parse(row.startsAt??'');if(!Number.isFinite(start)||start<now||['CANCELLED','CANCELED','COMPLETED','FAILED','ERROR'].includes(row.status?.toUpperCase()))return false;
  return true;
 }).sort((a,b)=>Date.parse(a.startsAt!)-Date.parse(b.startsAt!)||a.id.localeCompare(b.id));
}
@Injectable()
export class WorkspaceOverviewData {
 private readonly projects=inject(ProjectService);private readonly drafts=inject(DocumentDrafts);
 private readonly http=inject(HttpClient);private readonly auth=inject(AuthService);
 projectsIn(workspaceId:string){
  return this.projects.list(workspaceId,{size:100,sort:'updatedAt,desc',status:'ACTIVE'}).pipe(
   expand(page=>page.number+1<page.totalPages?this.projects.list(workspaceId,{size:100,page:page.number+1,sort:'updatedAt,desc',status:'ACTIVE'}):EMPTY),
   reduce((state,page:ProjectPage)=>{
    if(page.content.some(project=>project.workspaceId!==workspaceId||project.status!=='ACTIVE'))throw new Error('La liste ne correspond pas à cet espace.');
    return {projects:[...state.projects,...page.content],teams:{...state.teams,...page.teams},total:page.totalElements};
   },{projects:[],teams:{},total:0} as OverviewProjects),
   map(state=>{if(state.projects.length!==state.total||new Set(state.projects.map(p=>p.id)).size!==state.total)throw new Error('Les projets ont changé pendant le chargement. Actualisez la vue d’ensemble.');return state;})
  );
 }
 documentsIn(actorId:string,workspaceId:string,projects:Project[]):OverviewDocument[]{
  return projects.flatMap(project=>this.drafts.read(actorId,{workspaceId,projectId:project.id}).map(draft=>({
   id:draft.id,title:draft.title||'Sans titre',excerpt:draft.content.replace(/\s+/g,' ').trim().slice(0,110),projectId:project.id,projectName:project.name
  })));
 }
 meetings(){
  return defer(()=>this.auth.accessToken()).pipe(switchMap(token=>this.http.get<OverviewMeeting[]>(this.auth.apiBaseUrl()+'/api/meetings',{headers:{Authorization:'Bearer '+token,Accept:'application/json'}})),timeout(15000),
   map(rows=>{if(!Array.isArray(rows))throw new Error('Réponse de réunions invalide.');return rows;}));
 }
}
