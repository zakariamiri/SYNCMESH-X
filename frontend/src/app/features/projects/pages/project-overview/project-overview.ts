import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { map, timer } from 'rxjs';
import { Icon } from '../../../../shared/icon';
import { ProfileAvatar } from '../../../../shared/profile-avatar';
import { ProjectContextStore } from '../../services/project-context.store';
import { ProjectOverviewStore } from '../../services/project-overview.store';
import { KanbanService } from '../../../kanban/services/kanban.service';
import { FilesApi } from '../../../files/files-api';
import { Task, PRIORITIES } from '../../../kanban/models/kanban.model';
import { meetingCountdown, WorkspaceOverviewData } from '../../../workspaces/services/workspace-overview-data';
import { ROLE_LABELS, WorkspaceRole } from '../../../workspaces/models/workspace.model';
@Component({
 selector:'pm-project-overview',imports:[DatePipe,RouterLink,Icon,ProfileAvatar],
 providers:[KanbanService,FilesApi,WorkspaceOverviewData,ProjectOverviewStore],
 templateUrl:'./project-overview.html',styleUrls:['./project-overview.css','./project-overview-panels.css','./project-overview-motion.css']
})
export class ProjectOverview {
 readonly context=inject(ProjectContextStore);readonly dash=inject(ProjectOverviewStore);
 private readonly clock=toSignal(timer(0,60000).pipe(map(()=>Date.now())),{initialValue:Date.now()});
 readonly nextMeeting=computed(()=>this.dash.meetings()[0]??null);
 readonly priorities=PRIORITIES;
 constructor(){effect(()=>{this.dash.key();untracked(()=>this.dash.load());});effect(()=>this.dash.now.set(this.clock()));}
 moduleLink(module:string){const p=this.context.project();return p?['/workspaces',p.workspaceId,'projects',p.id,module]:[];}
 meetingLink(id:string){return [...this.moduleLink('meetings'),id];}
 countdown(value:string|null){return meetingCountdown(value,this.dash.now());}
 date(value:string|null,part:'time'|'full'='full'){if(!value||!Number.isFinite(Date.parse(value)))return 'Date à préciser';return new Intl.DateTimeFormat('fr-FR',{timeZone:'Africa/Casablanca',...(part==='time'?{hour:'2-digit',minute:'2-digit'}:{weekday:'short',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})} as Intl.DateTimeFormatOptions).format(new Date(value));}
 priority(value:string){return this.priorities.find(p=>p.value===value)?.label??value;}
 column(id:string){return this.dash.board()?.columns.find(c=>c.id===id)?.name??'Colonne';}
 assignees(task:Task){return this.dash.board()?.people.filter(person=>task.assigneeIds.includes(person.userId)).slice(0,3)??[];}
 overdue(task:Task){return !!this.dash.summary()?.overdue.some(item=>item.id===task.id);}
 role(value:string){return ROLE_LABELS[value as WorkspaceRole]??'Membre';}
 fileSize(size:number){if(!Number.isFinite(size)||size<0)return '—';return size<1024?size+' o':size<1048576?new Intl.NumberFormat('fr-FR',{maximumFractionDigits:1}).format(size/1024)+' Ko':new Intl.NumberFormat('fr-FR',{maximumFractionDigits:1}).format(size/1048576)+' Mo';}
}
