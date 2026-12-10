import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, defer, Observable, switchMap, throwError, timeout } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { ProjectScope } from '../../projects/models/project.model';
import { Board, Page, TaskActivity, TaskComment, TaskDetail } from '../models/kanban.model';
export class KanbanApiError extends Error { constructor(message:string,readonly status:number){super(message);} }
@Injectable()
export class KanbanService {
 private readonly http=inject(HttpClient);private readonly auth=inject(AuthService);
 request<T>(scope:ProjectScope,method:string,path='',body?:unknown):Observable<T>{
  return defer(()=>this.auth.accessToken()).pipe(switchMap(token=>this.http.request<T>(method,this.auth.apiBaseUrl()+'/api/workspaces/'+encodeURIComponent(scope.workspaceId)+'/projects/'+encodeURIComponent(scope.projectId)+'/kanban'+path,{body,headers:{Authorization:'Bearer '+token,Accept:'application/json'}})),timeout(15000),catchError((error:unknown)=>{
   const status=error instanceof HttpErrorResponse?error.status:0;
   const detail=error instanceof HttpErrorResponse&&typeof error.error?.detail==='string'?error.error.detail:null;
   return throwError(()=>new KanbanApiError(status>=400&&status<500&&detail?detail:status===401?'Votre session a expiré.':status===403?'Vous n’avez pas accès à ce tableau.':status===409?'Le tableau a changé. Vos saisies sont conservées ; vérifiez les nouvelles valeurs avant de réessayer.':'Le Kanban est temporairement inaccessible. Réessayez.',status));
  }));
 }
 board(scope:ProjectScope){return this.request<Board>(scope,'GET');}
 detail(scope:ProjectScope,id:string){return this.request<TaskDetail>(scope,'GET','/tasks/'+encodeURIComponent(id));}
 comments(scope:ProjectScope,id:string,page:number){return this.request<Page<TaskComment>>(scope,'GET','/tasks/'+encodeURIComponent(id)+'/comments?page='+page);}
 activities(scope:ProjectScope,id:string,page:number){return this.request<Page<TaskActivity>>(scope,'GET','/tasks/'+encodeURIComponent(id)+'/activities?page='+page);}
}
