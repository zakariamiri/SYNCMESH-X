export type Priority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
export interface KanbanPerson { userId: string; displayName: string; email: string; avatarUrl?: string | null; role: string; }
export interface BoardColumn { id: string; name: string; color: string; position: number; completed: boolean; }
export interface Task { id: string; projectId: string; columnId: string; title: string; description: string; priority: Priority; position: number; dueDate: string | null; archived: boolean; createdBy: string; createdAt: string; updatedAt: string; version: number; assigneeIds: string[]; labels: string[]; commentCount: number; canEdit: boolean; canDelete: boolean; }
export interface Board { id: string; workspaceId: string; projectId: string; name: string; version: number; columns: BoardColumn[]; tasks: Task[]; people: KanbanPerson[]; canCreate: boolean; canManage: boolean; canAssign: boolean; }
export interface Page<T> { content: T[]; number: number; size: number; totalElements: number; totalPages: number; }
export interface TaskComment { id: string; authorId: string; authorName: string; content: string; createdAt: string; updatedAt: string; version: number; canEdit: boolean; }
export interface TaskActivity { id: string; actorId: string; actorName: string; kind: string; description: string; createdAt: string; }
export interface TaskDetail { task: Task; comments: Page<TaskComment>; activities: Page<TaskActivity>; }
export interface TaskInput { title: string; description: string; columnId: string; priority: Priority; dueDate: string | null; assigneeIds: string[]; labels: string[]; version?: number; }
export const PRIORITIES: { value: Priority; label: string }[] = [{value:'LOW',label:'Basse'},{value:'MEDIUM',label:'Normale'},{value:'HIGH',label:'Haute'},{value:'URGENT',label:'Urgente'}];
export interface KanbanFilters { search: string; assignee: string; priority: string; due: string; mine: boolean; archived: boolean; }
export const EMPTY_FILTERS: KanbanFilters = {search:'',assignee:'',priority:'',due:'',mine:false,archived:false};
export function matchesTask(task: Task, filters: KanbanFilters, actor: string, columns: BoardColumn[], today = new Date()): boolean {
 const done=columns.some(c=>c.id===task.columnId&&c.completed);
 const date=new Date(today.getFullYear(),today.getMonth(),today.getDate());const soon=new Date(date);soon.setDate(soon.getDate()+3);
 const due=task.dueDate ? new Date(task.dueDate+'T00:00:00') : null;
 return task.archived===filters.archived && task.title.toLocaleLowerCase('fr').includes(filters.search.trim().toLocaleLowerCase('fr'))
  && (!filters.priority||task.priority===filters.priority)&&(!filters.assignee||task.assigneeIds.includes(filters.assignee))&&(!filters.mine||task.assigneeIds.includes(actor))
  && (!filters.due||(filters.due==='NONE'?!due:filters.due==='DONE'?done:!!due&&!done&&(filters.due==='OVERDUE'?due<date:due>=date&&due<=soon)));
}
export function moveTask(board: Board, taskId: string, columnId: string, position: number): Board {
 const task=board.tasks.find(t=>t.id===taskId);if(!task||task.archived||!board.columns.some(c=>c.id===columnId))return board;
 const source=board.tasks.filter(t=>!t.archived&&t.columnId===task.columnId&&t.id!==taskId).sort((a,b)=>a.position-b.position);
 const target=task.columnId===columnId?source:board.tasks.filter(t=>!t.archived&&t.columnId===columnId).sort((a,b)=>a.position-b.position);
 if(position<0||position>target.length)return board;
 target.splice(position,0,{...task,columnId});const updates=new Map<string,Task>();source.forEach((t,i)=>updates.set(t.id,{...t,position:i}));target.forEach((t,i)=>updates.set(t.id,{...t,position:i}));
 return {...board,tasks:board.tasks.map(t=>updates.get(t.id)??t)};
}
