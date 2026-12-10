package org.sid.project_service.service;
import java.time.*;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.sid.project_service.dto.KanbanDto.*;
import org.sid.project_service.entity.*;
import org.sid.project_service.repository.*;
import org.sid.project_service.service.KanbanAccess.Scope;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import static org.sid.project_service.service.KanbanAccess.fail;

/** Transaction boundary for one project board. Every command checks the route scope and revision. */
@Service @Transactional
public class KanbanService {
 private final KanbanAccess access;private final BoardRepository boards;private final BoardColumnRepository columns;
 private final TaskRepository tasks;private final TaskAssigneeRepository assignees;private final TaskCommentRepository comments;
 private final TaskActivityRepository activities;private final KanbanOutboxRepository outbox;
 public KanbanService(KanbanAccess access,BoardRepository boards,BoardColumnRepository columns,TaskRepository tasks,TaskAssigneeRepository assignees,TaskCommentRepository comments,TaskActivityRepository activities,KanbanOutboxRepository outbox){
  this.access=access;this.boards=boards;this.columns=columns;this.tasks=tasks;this.assignees=assignees;this.comments=comments;this.activities=activities;this.outbox=outbox;
 }
 public BoardView board(UUID wid,UUID pid,Jwt actor){var scope=access.require(wid,pid,actor,true);return snapshot(scope,ensure(pid));}
 private Board ensure(UUID pid){
  return boards.findByProjectId(pid).orElseGet(()->{
   var board=boards.saveAndFlush(new Board(pid));
   columns.saveAll(List.of(new BoardColumn(board.getId(),"À faire","#7d8b75",0,false),new BoardColumn(board.getId(),"En cours","#c98248",1,false),new BoardColumn(board.getId(),"Terminé","#2f6955",2,true)));
   columns.flush();return board;
  });
 }
 private Board command(Scope scope,Long expected){
  writable(scope);var board=ensure(scope.project().getId());
  if(expected==null||!expected.equals(board.getVersion()))throw fail(409,"Le tableau a changé. Actualisez-le avant de réappliquer votre modification.");
  return board;
 }
 private void writable(Scope scope){if(!scope.writable())throw fail(scope.permission().archived()||scope.project().getStatus()==ProjectStatus.ARCHIVED?409:403,"Ce tableau est en lecture seule pour votre compte ou ce projet archivé.");}
 private void admin(Scope scope){writable(scope);if(!scope.admin())throw fail(403,"La gestion des colonnes et des responsables est réservée aux administrateurs de l’espace.");}
 private void revision(Task task,Long version){if(version==null||!version.equals(task.getVersion()))throw fail(409,"Cette tâche a changé. Rechargez-la puis réappliquez votre modification.");}
 private Task task(UUID pid,UUID tid){return tasks.findByIdAndProjectId(tid,pid).orElseThrow(()->fail(404,"Tâche introuvable dans ce projet."));}
 private BoardColumn column(Board board,UUID id){return columns.findByIdAndBoardId(id,board.getId()).orElseThrow(()->fail(404,"Colonne introuvable dans ce tableau."));}
 private List<UUID> effectiveAssignees(Task task,Scope scope){
  return assignees.findAllByTaskId(task.getId()).stream().filter(a->scope.people().containsKey(a.getUserId())&&scope.people().get(a.getUserId()).joinedAt().equals(a.getWorkspaceJoinedAt())).map(TaskAssignee::getUserId).toList();
 }
 private boolean editable(Task task,Scope scope){return scope.writable()&&(scope.admin()||task.getCreatedBy().equals(scope.actor())||effectiveAssignees(task,scope).contains(scope.actor()));}
 private void edit(Task task,Scope scope){if(!editable(task,scope))throw fail(403,"Vous pouvez modifier les tâches que vous avez créées ou qui vous sont attribuées.");if(task.isArchived())throw fail(409,"Restaurez cette tâche avant de la modifier.");}
 private BoardView finish(Scope scope,Board board){tasks.flush();columns.flush();board.touch();boards.saveAndFlush(board);return snapshot(scope,board);}
 private BoardView snapshot(Scope scope,Board board){
  var rows=tasks.findAllByProjectIdOrderByPositionAscIdAsc(scope.project().getId());
  var people=scope.people().values().stream().sorted(Comparator.comparing(p->p.displayName()==null?"":p.displayName(),String.CASE_INSENSITIVE_ORDER))
   .map(p->new Person(p.userId(),p.displayName(),p.email(),p.avatarUrl(),p.role())).toList();
  return new BoardView(board.getId(),scope.project().getWorkspaceId(),scope.project().getId(),board.getName(),board.getVersion(),
   columns.findAllByBoardIdOrderByPositionAscIdAsc(board.getId()).stream().map(c->new ColumnView(c.getId(),c.getName(),c.getColor(),c.getPosition(),c.isCompleted())).toList(),
   views(rows,scope),people,scope.writable(),scope.writable()&&scope.admin(),scope.writable()&&scope.admin());
 }
 private List<TaskView> views(List<Task> rows,Scope scope){
  if(rows.isEmpty())return List.of();
  var assigned=assignees.findAllByTaskIdIn(rows.stream().map(Task::getId).toList()).stream()
   .filter(a->scope.people().containsKey(a.getUserId())&&scope.people().get(a.getUserId()).joinedAt().equals(a.getWorkspaceJoinedAt()))
   .collect(Collectors.groupingBy(TaskAssignee::getTaskId,Collectors.mapping(TaskAssignee::getUserId,Collectors.toList())));
  var counts=new HashMap<UUID,Long>();for(var count:comments.countByProject(scope.project().getId()))counts.put((UUID)count[0],((Number)count[1]).longValue());
  return rows.stream().map(t->view(t,scope,assigned.getOrDefault(t.getId(),List.of()),counts.getOrDefault(t.getId(),0L))).toList();
 }
 private TaskView view(Task t,Scope scope,List<UUID> assigned){return view(t,scope,assigned,comments.countByTaskId(t.getId()));}
 private TaskView view(Task t,Scope scope,List<UUID> assigned,long commentCount){boolean edit=scope.writable()&&(scope.admin()||t.getCreatedBy().equals(scope.actor())||assigned.contains(scope.actor()));
  return new TaskView(t.getId(),t.getProjectId(),t.getColumnId(),t.getTitle(),t.getDescription(),t.getPriority(),t.getPosition(),t.getDueDate(),t.isArchived(),t.getCreatedBy(),t.getCreatedAt(),t.getUpdatedAt(),t.getVersion(),assigned,t.getLabels().stream().sorted().toList(),commentCount,edit,scope.writable()&&scope.admin()&&t.isArchived());
 }
 public BoardView renameBoard(UUID wid,UUID pid,Jwt actor,BoardChange input){var scope=access.require(wid,pid,actor,true);admin(scope);var board=command(scope,input.boardVersion());board.setName(input.name().strip());return finish(scope,board);}
 public BoardView addColumn(UUID wid,UUID pid,Jwt actor,ColumnInput input){
  var scope=access.require(wid,pid,actor,true);admin(scope);var board=command(scope,input.boardVersion());var existing=columns.findAllByBoardIdOrderByPositionAscIdAsc(board.getId());
  if(existing.size()>=30)throw fail(400,"Un tableau peut contenir au maximum 30 colonnes.");
  columns.save(new BoardColumn(board.getId(),input.name().strip(),input.color(),existing.size(),input.completed()));return finish(scope,board);
 }
 public BoardView updateColumn(UUID wid,UUID pid,UUID cid,Jwt actor,ColumnInput input){
  var scope=access.require(wid,pid,actor,true);admin(scope);var board=command(scope,input.boardVersion());var col=column(board,cid);
  col.setName(input.name().strip());col.setColor(input.color());col.setCompleted(input.completed());return finish(scope,board);
 }
 public BoardView reorderColumns(UUID wid,UUID pid,Jwt actor,ColumnOrder input){
  var scope=access.require(wid,pid,actor,true);admin(scope);var board=command(scope,input.boardVersion());var existing=columns.findAllByBoardIdOrderByPositionAscIdAsc(board.getId());
  if(input.columnIds().size()!=existing.size()||!new HashSet<>(input.columnIds()).equals(existing.stream().map(BoardColumn::getId).collect(Collectors.toSet())))throw fail(400,"L’ordre doit contenir chaque colonne du tableau exactement une fois.");
  var index=existing.stream().collect(Collectors.toMap(BoardColumn::getId,Function.identity()));for(int i=0;i<input.columnIds().size();i++)index.get(input.columnIds().get(i)).setPosition(i);return finish(scope,board);
 }
 public BoardView deleteColumn(UUID wid,UUID pid,UUID cid,Jwt actor,ColumnRemoval input){
  var scope=access.require(wid,pid,actor,true);admin(scope);var board=command(scope,input.boardVersion());var col=column(board,cid);
  var existing=columns.findAllByBoardIdOrderByPositionAscIdAsc(board.getId());if(existing.size()==1)throw fail(409,"Conservez au moins une colonne dans le tableau.");
  var contained=tasks.findAllByColumnIdOrderByPositionAscIdAsc(cid);
  if(!contained.isEmpty()){
   if(input.targetColumnId()==null||cid.equals(input.targetColumnId()))throw fail(409,"Choisissez une autre colonne pour déplacer les tâches, y compris les tâches archivées.");
   var target=column(board,input.targetColumnId());int position=(int)tasks.findAllByColumnIdOrderByPositionAscIdAsc(target.getId()).stream().filter(t->!t.isArchived()).count();
   for(var t:contained){t.setColumnId(target.getId());t.setPosition(position++);t.touch();activity(scope,t,"COLUMN_CHANGED","a déplacé la tâche de "+col.getName()+" vers "+target.getName()+".");notify(scope,t,"TASK_UPDATED",effectiveAssignees(t,scope));}
   tasks.flush();
  }
  columns.delete(col);for(int i=0,j=0;i<existing.size();i++)if(!existing.get(i).getId().equals(cid))existing.get(i).setPosition(j++);return finish(scope,board);
 }
 public BoardView createTask(UUID wid,UUID pid,Jwt actor,TaskInput input){
  var scope=access.require(wid,pid,actor,true);var board=command(scope,input.boardVersion());column(board,input.columnId());
  var task=new Task(pid,board.getId(),input.columnId(),scope.actor());task.setTitle(input.title().strip());task.setDescription(input.description()==null?"":input.description().strip());task.setPriority(input.priority());task.setDueDate(input.dueDate());
  task.setLabels(labels(input.labels()));task.setPosition(activeIn(input.columnId()).size());tasks.saveAndFlush(task);
  activity(scope,task,"TASK_CREATED","a créé la tâche.");
  assign(scope,task,input.assigneeIds()==null?List.of():input.assigneeIds());notify(scope,task,"TASK_CREATED",effectiveAssignees(task,scope));return finish(scope,board);
 }
 public BoardView updateTask(UUID wid,UUID pid,UUID tid,Jwt actor,TaskInput input){
  var scope=access.require(wid,pid,actor,true);var board=command(scope,input.boardVersion());var task=task(pid,tid);edit(task,scope);revision(task,input.version());column(board,input.columnId());
  if(!task.getTitle().equals(input.title().strip()))activity(scope,task,"TITLE_CHANGED","a renommé la tâche en « "+input.title().strip()+" ».");
  String description=input.description()==null?"":input.description().strip();if(!task.getDescription().equals(description))activity(scope,task,"DESCRIPTION_CHANGED","a modifié la description.");
  if(task.getPriority()!=input.priority())activity(scope,task,"PRIORITY_CHANGED","a changé la priorité : "+input.priority()+".");
  if(!Objects.equals(task.getDueDate(),input.dueDate()))activity(scope,task,"DUE_DATE_CHANGED",input.dueDate()==null?"a supprimé l’échéance.":"a fixé l’échéance au "+input.dueDate()+".");
  var labels=labels(input.labels());if(!task.getLabels().equals(labels))activity(scope,task,"LABELS_CHANGED","a modifié les étiquettes.");
  if(!task.getColumnId().equals(input.columnId()))moveWithin(scope,board,task,input.columnId(),activeIn(input.columnId()).size());
  task.setTitle(input.title().strip());task.setDescription(description);task.setPriority(input.priority());task.setDueDate(input.dueDate());task.setLabels(labels);
  if(input.assigneeIds()!=null)assign(scope,task,input.assigneeIds());task.touch();notify(scope,task,"TASK_UPDATED",effectiveAssignees(task,scope));return finish(scope,board);
 }
 private Set<String> labels(List<String> labels){return labels==null?new LinkedHashSet<>():labels.stream().map(String::strip).collect(Collectors.toCollection(LinkedHashSet::new));}
 private List<Task> activeIn(UUID cid){return tasks.findAllByColumnIdOrderByPositionAscIdAsc(cid).stream().filter(t->!t.isArchived()).collect(Collectors.toCollection(ArrayList::new));}
 private void positions(List<Task> list){for(int i=0;i<list.size();i++){var task=list.get(i);if(task.getPosition()!=i){task.setPosition(i);task.touch();}}}
 private void moveWithin(Scope scope,Board board,Task task,UUID targetId,int position){
  var target=column(board,targetId);var previous=column(board,task.getColumnId());UUID old=task.getColumnId();
  var source=activeIn(old);source.removeIf(t->t.getId().equals(task.getId()));var destination=old.equals(targetId)?source:activeIn(targetId);
  if(position>destination.size())throw fail(400,"La position cible n’est plus valide.");
  task.setColumnId(targetId);destination.add(position,task);positions(destination);if(!old.equals(targetId))positions(source);task.touch();
  activity(scope,task,old.equals(targetId)?"TASK_REORDERED":"COLUMN_CHANGED",old.equals(targetId)?"a réorganisé la tâche.":"a déplacé la tâche de "+previous.getName()+" vers "+target.getName()+".");
 }
 public BoardView move(UUID wid,UUID pid,UUID tid,Jwt actor,Move input){
  var scope=access.require(wid,pid,actor,true);var board=command(scope,input.boardVersion());var task=task(pid,tid);edit(task,scope);revision(task,input.version());moveWithin(scope,board,task,input.columnId(),input.position());notify(scope,task,"TASK_UPDATED",effectiveAssignees(task,scope));return finish(scope,board);
 }
 private void assign(Scope scope,Task task,List<UUID> requested){
  var wanted=new LinkedHashSet<>(requested);var current=assignees.findAllByTaskId(task.getId());var effective=new HashSet<>(effectiveAssignees(task,scope));
  if(wanted.equals(effective))return;admin(scope);
  for(var id:wanted){var person=scope.people().get(id);if(person==null||"VIEWER".equals(person.role()))throw fail(400,"Chaque responsable doit être un membre actif autorisé à participer à ce projet.");}
  var retained=new HashSet<UUID>();
  for(var assignment:current){
   var person=scope.people().get(assignment.getUserId());boolean keep=wanted.contains(assignment.getUserId())&&person!=null&&person.joinedAt().equals(assignment.getWorkspaceJoinedAt());
   if(keep)retained.add(assignment.getUserId());else{
    assignees.delete(assignment);if(effective.contains(assignment.getUserId())){activity(scope,task,"TASK_UNASSIGNED","a retiré "+person.displayName()+" des responsables.");notify(scope,task,"TASK_UNASSIGNED",List.of(assignment.getUserId()));}
   }
  }
  assignees.flush();
  for(var id:wanted)if(!retained.contains(id)){
   var person=scope.people().get(id);assignees.save(new TaskAssignee(task.getId(),id,person.joinedAt(),scope.actor()));
   activity(scope,task,"TASK_ASSIGNED","a affecté "+person.displayName()+" à la tâche.");notify(scope,task,"TASK_ASSIGNED",List.of(id));
  }
  task.touch();assignees.flush();
 }
 public BoardView assignTask(UUID wid,UUID pid,UUID tid,Jwt actor,Assign input){
  var scope=access.require(wid,pid,actor,true);admin(scope);var board=command(scope,input.boardVersion());var task=task(pid,tid);edit(task,scope);revision(task,input.version());assign(scope,task,input.userIds());return finish(scope,board);
 }
 public BoardView archive(UUID wid,UUID pid,UUID tid,Jwt actor,Revision input,boolean archived){
  var scope=access.require(wid,pid,actor,true);var board=command(scope,input.boardVersion());var task=task(pid,tid);revision(task,input.version());
  if(!editable(task,scope))throw fail(403,"Vous ne pouvez pas archiver ou restaurer cette tâche.");
  if(task.isArchived()!=archived){task.setArchived(archived);task.touch();if(!archived)task.setPosition(activeIn(task.getColumnId()).stream().filter(t->!t.getId().equals(tid)).toList().size());else positions(activeIn(task.getColumnId()));
   activity(scope,task,archived?"TASK_ARCHIVED":"TASK_RESTORED",archived?"a archivé la tâche.":"a restauré la tâche.");notify(scope,task,"TASK_UPDATED",effectiveAssignees(task,scope));}
  return finish(scope,board);
 }
 public BoardView deleteTask(UUID wid,UUID pid,UUID tid,Jwt actor,Revision input,String confirmation){
  var scope=access.require(wid,pid,actor,true);admin(scope);var board=command(scope,input.boardVersion());var task=task(pid,tid);revision(task,input.version());
  if(!task.isArchived())throw fail(409,"Archivez la tâche avant de la supprimer définitivement.");
  if(!task.getTitle().equals(confirmation))throw fail(400,"Saisissez le titre exact de la tâche pour confirmer la suppression.");
  tasks.delete(task);tasks.flush();return finish(scope,board);
 }
 @Transactional(readOnly=true)
 public TaskDetail detail(UUID wid,UUID pid,UUID tid,Jwt actor){
  var scope=access.require(wid,pid,actor,false);var task=task(pid,tid);
  return new TaskDetail(view(task,scope,effectiveAssignees(task,scope)),commentPage(scope,task,0,30),activityPage(task,0,30));
 }
 @Transactional(readOnly=true)
 public Slice<TaskView> list(UUID wid,UUID pid,Jwt actor,String search,TaskPriority priority,UUID assignee,String due,boolean archived,int page,int size){
  var scope=access.require(wid,pid,actor,false);page(page,size);if(search.length()>200||!Set.of("ALL","OVERDUE","SOON","NONE","DONE").contains(due))throw fail(400,"Filtres invalides.");
  var completed=columns.findAllByBoardIdOrderByPositionAscIdAsc(boards.findByProjectId(pid).orElseThrow(()->fail(404,"Tableau introuvable.")).getId()).stream().filter(BoardColumn::isCompleted).map(BoardColumn::getId).collect(Collectors.toSet());
  String term=search.strip().toLowerCase(Locale.ROOT).replace("!","!!").replace("%","!%").replace("_","!_");
  Specification<Task> filter=(root,query,cb)->{
   var rules=new ArrayList<jakarta.persistence.criteria.Predicate>();
   rules.add(cb.equal(root.get("projectId"),pid));rules.add(cb.equal(root.get("archived"),archived));
   rules.add(cb.like(cb.lower(root.get("title")),"%"+term+"%",'!'));
   if(priority!=null)rules.add(cb.equal(root.get("priority"),priority));
   if(assignee!=null){
    var person=scope.people().get(assignee);
    if(person==null)rules.add(cb.disjunction());else{
     var sub=query.subquery(UUID.class);var assignment=sub.from(TaskAssignee.class);
     sub.select(assignment.get("id")).where(cb.equal(assignment.get("taskId"),root.get("id")),cb.equal(assignment.get("userId"),assignee),cb.equal(assignment.get("workspaceJoinedAt"),person.joinedAt()));rules.add(cb.exists(sub));
    }
   }
   var finished=completed.isEmpty()?cb.disjunction():root.get("columnId").in(completed);LocalDate today=LocalDate.now(ZoneOffset.UTC);
   switch(due){
    case "OVERDUE"->{rules.add(cb.not(finished));rules.add(cb.lessThan(root.get("dueDate"),today));}
    case "SOON"->{rules.add(cb.not(finished));rules.add(cb.between(root.get("dueDate"),today,today.plusDays(3)));}
    case "NONE"->rules.add(cb.isNull(root.get("dueDate")));case "DONE"->rules.add(finished);default->{}
   }return cb.and(rules.toArray(jakarta.persistence.criteria.Predicate[]::new));
  };
  var rows=tasks.findAll(filter,PageRequest.of(page,size,Sort.by("columnId","position","id")));
  return new Slice<>(views(rows.getContent(),scope),page,size,rows.getTotalElements(),rows.getTotalPages());
 }
 private void page(int page,int size){if(page<0||page>100000||size<1||size>100)throw fail(400,"Pagination invalide.");}
 private CommentView commentView(Scope scope,Task task,TaskComment comment){return new CommentView(comment.getId(),comment.getAuthorId(),comment.getAuthorName(),comment.getContent(),comment.getCreatedAt(),comment.getUpdatedAt(),comment.getVersion(),scope.writable()&&!task.isArchived()&&(scope.admin()||comment.getAuthorId().equals(scope.actor())));}
 private Slice<CommentView> commentPage(Scope scope,Task task,int page,int size){page(page,size);var result=comments.findAllByTaskId(task.getId(),PageRequest.of(page,size,Sort.by("createdAt","id")));return new Slice<>(result.getContent().stream().map(c->commentView(scope,task,c)).toList(),page,size,result.getTotalElements(),result.getTotalPages());}
 private Slice<ActivityView> activityPage(Task task,int page,int size){page(page,size);var result=activities.findAllByTaskId(task.getId(),PageRequest.of(page,size,Sort.by(Sort.Direction.DESC,"createdAt","id")));return new Slice<>(result.getContent().stream().map(a->new ActivityView(a.getId(),a.getActorId(),a.getActorName(),a.getKind(),a.getDescription(),a.getCreatedAt())).toList(),page,size,result.getTotalElements(),result.getTotalPages());}
 @Transactional(readOnly=true) public Slice<CommentView> comments(UUID wid,UUID pid,UUID tid,Jwt actor,int page,int size){var scope=access.require(wid,pid,actor,false);return commentPage(scope,task(pid,tid),page,size);}
 @Transactional(readOnly=true) public Slice<ActivityView> activities(UUID wid,UUID pid,UUID tid,Jwt actor,int page,int size){access.require(wid,pid,actor,false);return activityPage(task(pid,tid),page,size);}
 public BoardView addComment(UUID wid,UUID pid,UUID tid,Jwt actor,CommentInput input){
  var scope=access.require(wid,pid,actor,true);var board=command(scope,input.boardVersion());var task=task(pid,tid);if(task.isArchived())throw fail(409,"Restaurez cette tâche pour commenter.");
  comments.save(new TaskComment(tid,scope.actor(),scope.actorName(),input.content().strip()));activity(scope,task,"TASK_COMMENTED","a ajouté un commentaire.");notify(scope,task,"TASK_COMMENTED",effectiveAssignees(task,scope));comments.flush();return finish(scope,board);
 }
 public BoardView changeComment(UUID wid,UUID pid,UUID tid,UUID cid,Jwt actor,CommentInput input,boolean delete){
  var scope=access.require(wid,pid,actor,true);var board=command(scope,input.boardVersion());var task=task(pid,tid);var comment=comments.findByIdAndTaskId(cid,tid).orElseThrow(()->fail(404,"Commentaire introuvable."));
  if(!commentView(scope,task,comment).canEdit())throw fail(403,"Vous ne pouvez modifier que vos propres commentaires.");
  if(!Objects.equals(comment.getVersion(),input.version()))throw fail(409,"Ce commentaire a changé. Actualisez-le.");
  if(delete)comments.delete(comment);else comment.revise(input.content().strip());
  activity(scope,task,delete?"COMMENT_DELETED":"COMMENT_UPDATED",delete?"a supprimé un commentaire.":"a modifié un commentaire.");comments.flush();return finish(scope,board);
 }
 private void activity(Scope scope,Task task,String kind,String description){activities.save(new TaskActivity(task.getId(),scope.actor(),scope.actorName(),kind,description));}
 private void notify(Scope scope,Task task,String kind,Collection<UUID> recipients){
  recipients.stream().distinct().filter(id->!id.equals(scope.actor())&&scope.people().containsKey(id)).forEach(id->outbox.save(new KanbanOutbox(scope.project().getWorkspaceId(),task,id,kind)));
 }
}
