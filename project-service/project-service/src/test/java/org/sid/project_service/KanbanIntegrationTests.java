package org.sid.project_service;
import com.jayway.jsonpath.JsonPath;
import java.time.*;
import java.util.*;
import org.junit.jupiter.api.*;
import org.sid.project_service.client.*;
import org.sid.project_service.entity.*;
import org.sid.project_service.exception.ProjectException;
import org.sid.project_service.repository.*;
import org.sid.project_service.service.KanbanOutboxDispatcher;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.*;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.transaction.annotation.Transactional;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(properties={"spring.config.import=","spring.cloud.config.enabled=false"}) @AutoConfigureMockMvc @ActiveProfiles("test") @Transactional
class KanbanIntegrationTests {
 @Autowired MockMvc mvc;@Autowired ProjectRepository projects;@Autowired ProjectMembershipRepository memberships;
 @Autowired BoardRepository boards;@Autowired TaskRepository tasks;@Autowired TaskAssigneeRepository assignments;
 @Autowired TaskActivityRepository activities;@Autowired KanbanOutboxRepository outbox;@Autowired KanbanOutboxDispatcher dispatcher;
 @MockitoBean WorkspaceClient workspaces;
 final UUID wid=UUID.randomUUID(),otherWid=UUID.randomUUID(),owner=UUID.randomUUID(),admin=UUID.randomUUID(),member=UUID.randomUUID(),teammate=UUID.randomUUID(),viewer=UUID.randomUUID(),outsider=UUID.randomUUID();
 UUID pid,otherPid;String root;Map<String,Object> board;boolean archivedWorkspace;
 final tools.jackson.databind.json.JsonMapper json=new tools.jackson.databind.json.JsonMapper();
 @BeforeEach void setup()throws Exception {
  var project=projects.saveAndFlush(new Project(wid,"Projet A","",owner,"Propriétaire"));pid=project.getId();
  otherPid=projects.saveAndFlush(new Project(otherWid,"Projet B","",owner,"Propriétaire")).getId();root="/api/workspaces/"+wid+"/projects/"+pid+"/kanban";
  for(UUID user:List.of(member,teammate,viewer))memberships.save(new ProjectMembership(pid,user,Instant.EPOCH,owner));memberships.flush();
  when(workspaces.permissions(any(),any())).thenAnswer(call->{UUID w=call.getArgument(0);Jwt token=call.getArgument(1);UUID u=UUID.fromString(token.getSubject());if(!List.of(wid,otherWid).contains(w))throw new ProjectException(404,"Espace absent");String role=u.equals(owner)?"OWNER":u.equals(admin)?"ADMIN":u.equals(viewer)?"VIEWER":"MEMBER";return new WorkspacePermission(w,u,"Équipe",role,archivedWorkspace,true,!archivedWorkspace&&Set.of("OWNER","ADMIN").contains(role),Instant.EPOCH);});
  when(workspaces.members(any(),any())).thenReturn(List.of(person(owner,"OWNER"),person(admin,"ADMIN"),person(member,"MEMBER"),person(teammate,"MEMBER"),person(viewer,"VIEWER"),person(outsider,"MEMBER")));
  refresh();
 }
 WorkspacePerson person(UUID user,String role){return new WorkspacePerson(user,"Membre "+user.toString().substring(0,4),"test@example.test",role,"ACTIVE",Instant.EPOCH);}
 RequestPostProcessor actor(UUID user){return jwt().jwt(j->j.subject(user.toString()).claim("role","authenticated"));}
 Map<String,Object> parse(String value){return JsonPath.read(value,"$");}
 String body(Object value){return json.writeValueAsString(value);}
 void refresh()throws Exception {board=parse(mvc.perform(get(root).with(actor(owner))).andExpect(status().isOk()).andReturn().getResponse().getContentAsString());}
 long bv(){return ((Number)board.get("version")).longValue();}
 @SuppressWarnings("unchecked") List<Map<String,Object>> columns(){return (List<Map<String,Object>>)board.get("columns");}
 String cid(int i){return columns().get(i).get("id").toString();}
 @SuppressWarnings("unchecked") List<Map<String,Object>> taskList(){return (List<Map<String,Object>>)board.get("tasks");}
 Map<String,Object> task(String id){return taskList().stream().filter(t->id.equals(t.get("id"))).findFirst().orElseThrow();}
 Map<String,Object> revision(String id){return Map.of("boardVersion",bv(),"version",task(id).get("version"));}
 Map<String,Object> input(String title,String column,List<UUID> assigned){
  var data=new HashMap<String,Object>();data.put("boardVersion",bv());data.put("title",title);data.put("description","Description");data.put("columnId",column);data.put("priority","MEDIUM");data.put("assigneeIds",assigned);data.put("labels",List.of("Backend"));return data;
 }
 ResultActions command(String method,String path,UUID user,Map<String,Object> input)throws Exception{
  return mvc.perform(request(org.springframework.http.HttpMethod.valueOf(method),root+path).with(actor(user)).contentType("application/json").content(body(input)));
 }
 void ok(String method,String path,UUID user,Map<String,Object> input,int status)throws Exception {board=parse(command(method,path,user,input).andExpect(status().is(status)).andReturn().getResponse().getContentAsString());}
 String create(String title,List<UUID> assigned)throws Exception{
  Set<Object> before=new HashSet<>();taskList().forEach(t->before.add(t.get("id")));ok("POST","/tasks",owner,input(title,cid(0),assigned),201);
  return taskList().stream().filter(t->!before.contains(t.get("id"))).findFirst().orElseThrow().get("id").toString();
 }
 @Test void initializesOneBoardAndThreeColumnsIdempotently()throws Exception {
  String id=board.get("id").toString();refresh();assertEquals(id,board.get("id"));assertEquals(1,boards.count());assertEquals(3,columns().size());assertEquals(List.of("À faire","En cours","Terminé"),columns().stream().map(c->c.get("name")).toList());
  mvc.perform(post(root).with(actor(member))).andExpect(status().isOk()).andExpect(jsonPath("$.id").value(id));assertEquals(1,boards.count());
 }
 @Test void managesColumnsAndPersistsTheirOrderAndCompletionSemantics()throws Exception {
  ok("POST","/columns",admin,Map.of("boardVersion",bv(),"name","Validation","color","#486d55","completed",false),201);
  String last=cid(3);ok("PATCH","/columns/"+last,owner,Map.of("boardVersion",bv(),"name","Accepté","color","#3a5c48","completed",true),200);
  var ids=new ArrayList<>(columns().stream().map(c->c.get("id")).toList());Collections.reverse(ids);
  ok("PATCH","/columns/reorder",owner,Map.of("boardVersion",bv(),"columnIds",ids),200);refresh();assertEquals("Accepté",columns().get(0).get("name"));assertEquals(true,columns().get(0).get("completed"));
  command("PATCH","/columns/reorder",owner,Map.of("boardVersion",bv(),"columnIds",List.of(cid(0),cid(0)))).andExpect(status().isBadRequest());
  ok("DELETE","/columns/"+last,owner,Map.of("boardVersion",bv()),200);assertEquals(3,columns().size());
 }
 @Test void refusesDeletingNonemptyColumnWithoutTransferAndMovesArchivedTasksToo()throws Exception {
  String id=create("Déplacer",List.of());ok("PATCH","/tasks/"+id+"/archive",owner,revision(id),200);String source=cid(0),target=cid(1);
  command("DELETE","/columns/"+source,owner,Map.of("boardVersion",bv())).andExpect(status().isConflict());
  ok("DELETE","/columns/"+source,owner,Map.of("boardVersion",bv(),"targetColumnId",target),200);assertEquals(target,task(id).get("columnId"));assertEquals(true,task(id).get("archived"));
 }
 @Test void createsUpdatesAndPersistsTaskFieldsAndRealHistory()throws Exception{
  String id=create("Initial",List.of(member,teammate));var change=input("Livrer le backend",cid(0),List.of(member));change.put("version",task(id).get("version"));change.put("description","Étapes détaillées");change.put("priority","URGENT");change.put("dueDate","2030-05-01");
  ok("PATCH","/tasks/"+id,owner,change,200);refresh();assertEquals("Livrer le backend",task(id).get("title"));assertEquals("URGENT",task(id).get("priority"));assertEquals("2030-05-01",task(id).get("dueDate"));assertEquals(List.of(member.toString()),task(id).get("assigneeIds"));
  mvc.perform(get(root+"/tasks/"+id+"/activities").with(actor(member))).andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(org.hamcrest.Matchers.greaterThanOrEqualTo(7)));
 }
 @Test void movesAcrossColumnsAndReordersTransactionally()throws Exception{
  String first=create("Première",List.of()),second=create("Deuxième",List.of()),third=create("Troisième",List.of());
  var move=new HashMap<>(revision(third));move.put("columnId",cid(0));move.put("position",0);ok("PATCH","/tasks/"+third+"/move",owner,move,200);
  assertEquals(0,((Number)task(third).get("position")).intValue());assertEquals(1,((Number)task(first).get("position")).intValue());
  move=new HashMap<>(revision(first));move.put("columnId",cid(1));move.put("position",0);ok("PATCH","/tasks/"+first+"/move",owner,move,200);refresh();
  assertEquals(cid(1),task(first).get("columnId"));assertEquals(1,((Number)task(second).get("position")).intValue());
 }
 @Test void rejectsStaleTaskAndBoardRevisionsWithoutSilentOverwrite()throws Exception{
  String id=create("Courant",List.of());var stale=input("Écrasé",cid(0),List.of());stale.put("version",task(id).get("version"));
  ok("POST","/tasks",owner,input("Autre",cid(0),List.of()),201);command("PATCH","/tasks/"+id,owner,stale).andExpect(status().isConflict());
  stale.put("boardVersion",bv());stale.put("version",999);command("PATCH","/tasks/"+id,owner,stale).andExpect(status().isConflict());assertEquals("Courant",task(id).get("title"));
 }
 @Test void validatesMultipleAssignmentsAndProtectsAssignmentPrivileges()throws Exception{
  String id=create("Équipe",List.of(member,teammate));
  var assign=new HashMap<>(revision(id));assign.put("userIds",List.of(member));ok("PATCH","/tasks/"+id+"/assignees",admin,assign,200);assertEquals(List.of(member.toString()),task(id).get("assigneeIds"));
  assign=new HashMap<>(revision(id));assign.put("userIds",List.of(outsider));command("PATCH","/tasks/"+id+"/assignees",owner,assign).andExpect(status().isBadRequest());
  assign.put("userIds",List.of(viewer));command("PATCH","/tasks/"+id+"/assignees",owner,assign).andExpect(status().isBadRequest());
  assign.put("userIds",List.of(teammate));command("PATCH","/tasks/"+id+"/assignees",member,assign).andExpect(status().isForbidden());
 }
 @Test void membersCreateAndEditOwnOrAssignedTasksButCannotEditOthers()throws Exception{
  ok("POST","/tasks",member,input("Ma tâche",cid(0),List.of()),201);String own=taskList().get(0).get("id").toString();
  var update=input("Ma modification",cid(0),List.of());update.put("version",task(own).get("version"));ok("PATCH","/tasks/"+own,member,update,200);
  String other=create("Privée",List.of());update=input("Interdite",cid(0),List.of());update.put("version",task(other).get("version"));command("PATCH","/tasks/"+other,member,update).andExpect(status().isForbidden());
  String assigned=create("Affectée",List.of(member));update=input("Autorisée",cid(0),List.of(member));update.put("version",task(assigned).get("version"));ok("PATCH","/tasks/"+assigned,member,update,200);
 }
 @Test void viewerIsReadOnlyAndUnassignedWorkspaceMemberCannotReadProject()throws Exception{
  mvc.perform(get(root).with(actor(viewer))).andExpect(status().isOk()).andExpect(jsonPath("$.canCreate").value(false));
  command("POST","/tasks",viewer,input("Interdite",cid(0),List.of())).andExpect(status().isForbidden());
  mvc.perform(get(root).with(actor(outsider))).andExpect(status().isForbidden());mvc.perform(get(root)).andExpect(status().isUnauthorized());
 }
 @Test void strictlyScopesWorkspaceProjectTaskAndColumnIds()throws Exception{
  String id=create("Isolée",List.of());String secondRoot="/api/workspaces/"+otherWid+"/projects/"+otherPid+"/kanban";
  var otherBoard=parse(mvc.perform(get(secondRoot).with(actor(owner))).andExpect(status().isOk()).andExpect(jsonPath("$.tasks.length()").value(0)).andReturn().getResponse().getContentAsString());
  mvc.perform(get(secondRoot+"/tasks/"+id).with(actor(owner))).andExpect(status().isNotFound());
  mvc.perform(get("/api/workspaces/"+otherWid+"/projects/"+pid+"/kanban").with(actor(owner))).andExpect(status().isNotFound());
  String foreignColumn=JsonPath.read(body(otherBoard),"$.columns[0].id");
  var move=new HashMap<>(revision(id));move.put("columnId",foreignColumn);move.put("position",0);command("PATCH","/tasks/"+id+"/move",owner,move).andExpect(status().isNotFound());
 }
 @Test void commentsArePersistentVersionedAndEditableOnlyByTheirAuthorOrAdmin()throws Exception{
  String id=create("Discussion",List.of());ok("POST","/tasks/"+id+"/comments",member,Map.of("boardVersion",bv(),"content","Premier commentaire"),201);
  String detail=mvc.perform(get(root+"/tasks/"+id).with(actor(owner))).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();String comment=JsonPath.read(detail,"$.comments.content[0].id");assertEquals(member.toString(),JsonPath.read(detail,"$.comments.content[0].authorId"));
  command("PATCH","/tasks/"+id+"/comments/"+comment,teammate,Map.of("boardVersion",bv(),"version",0,"content","Interdit")).andExpect(status().isForbidden());
  ok("PATCH","/tasks/"+id+"/comments/"+comment,member,Map.of("boardVersion",bv(),"version",0,"content","Corrigé"),200);
  command("PATCH","/tasks/"+id+"/comments/"+comment,member,Map.of("boardVersion",bv(),"version",0,"content","Ancien")).andExpect(status().isConflict());
  ok("DELETE","/tasks/"+id+"/comments/"+comment,member,Map.of("boardVersion",bv(),"version",1,"content","Corrigé"),200);assertEquals(0,((Number)task(id).get("commentCount")).intValue());
 }
 @Test void archivesRestoresAndDeletesOnlyAfterStrongConfirmation()throws Exception{
  String id=create("À supprimer",List.of(member));command("DELETE","/tasks/"+id+"?confirmation=À%20supprimer",owner,revision(id)).andExpect(status().isConflict());
  ok("PATCH","/tasks/"+id+"/archive",owner,revision(id),200);assertEquals(true,task(id).get("archived"));
  ok("PATCH","/tasks/"+id+"/restore",owner,revision(id),200);assertEquals(false,task(id).get("archived"));
  ok("PATCH","/tasks/"+id+"/archive",owner,revision(id),200);
  command("DELETE","/tasks/"+id+"?confirmation=incorrect",owner,revision(id)).andExpect(status().isBadRequest());
  ok("DELETE","/tasks/"+id+"?confirmation=À supprimer",owner,revision(id),200);assertFalse(tasks.existsById(UUID.fromString(id)));
 }
 @Test void searchesFiltersAndPaginatesWithoutMixingArchivedTasks()throws Exception{
  String id=create("Backend API",List.of(member));create("Frontend",List.of());create("Autre API",List.of());
  mvc.perform(get(root+"/tasks").with(actor(member)).param("search","API").param("size","1")).andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(2)).andExpect(jsonPath("$.totalPages").value(2));
  mvc.perform(get(root+"/tasks").with(actor(member)).param("assignee",member.toString())).andExpect(jsonPath("$.totalElements").value(1));
  ok("PATCH","/tasks/"+id+"/archive",owner,revision(id),200);
  mvc.perform(get(root+"/tasks").with(actor(owner)).param("archived","true")).andExpect(jsonPath("$.totalElements").value(1));
  mvc.perform(get(root+"/tasks").with(actor(owner)).param("size","101")).andExpect(status().isBadRequest());
 }
 @Test void recordsOutboxAtomicallyOmitsSelfNotificationsAndRetainsPendingEventsWithoutBroker()throws Exception{
  String id=create("Notifier",List.of(owner,member));assertTrue(outbox.findAll().stream().noneMatch(e->e.getRecipientId().equals(owner)));assertTrue(outbox.count()>0);assertEquals(0,dispatcher.dispatchPending());
  assertTrue(outbox.findAll().stream().allMatch(e->e.getDeliveredAt()==null&&e.getResourcePath().contains(pid.toString())&&e.getResourcePath().endsWith(id)));
 }
 @Test void rejectedMoveDoesNotChangeOrderVersionOrHistory()throws Exception{
  String id=create("Stable",List.of(member));long count=activities.count(),events=outbox.count(),version=bv();var move=new HashMap<>(revision(id));move.put("columnId",cid(1));move.put("position",99);
  command("PATCH","/tasks/"+id+"/move",owner,move).andExpect(status().isBadRequest());refresh();assertEquals(version,bv());assertEquals(count,activities.count());assertEquals(events,outbox.count());assertEquals(cid(0),task(id).get("columnId"));
 }
 @Test void workspaceOrProjectArchivePreventsWritesAndAuthorizationFailuresFailClosed()throws Exception{
  archivedWorkspace=true;command("POST","/tasks",owner,input("Interdite",cid(0),List.of())).andExpect(status().isConflict());archivedWorkspace=false;
  var project=projects.findById(pid).orElseThrow();project.archive(true);projects.flush();command("POST","/tasks",owner,input("Interdite",cid(0),List.of())).andExpect(status().isConflict());
  doThrow(new ProjectException(503,"Accès indisponibles")).when(workspaces).permissions(any(),any());mvc.perform(get(root).with(actor(owner))).andExpect(status().isServiceUnavailable());
 }
 @Test void staleWorkspaceMembershipNeverResurrectsAssigneeRights()throws Exception{
  String id=create("Ancienne affectation",List.of(member));when(workspaces.members(any(),any())).thenReturn(List.of(person(owner,"OWNER"),new WorkspacePerson(member,"Réinscrit","test@example.test","MEMBER","ACTIVE",Instant.EPOCH.plusSeconds(1))));
  refresh();assertEquals(List.of(),task(id).get("assigneeIds"));
  var assign=new HashMap<>(revision(id));assign.put("userIds",List.of(member));command("PATCH","/tasks/"+id+"/assignees",owner,assign).andExpect(status().isBadRequest());
 }
 @Test void validatesTaskAndColumnForms()throws Exception{
  var input=input(" ",cid(0),List.of());command("POST","/tasks",owner,input).andExpect(status().isBadRequest());input.put("title","Valide");input.put("labels",List.of("x".repeat(33)));command("POST","/tasks",owner,input).andExpect(status().isBadRequest());
  command("POST","/columns",owner,Map.of("boardVersion",bv(),"name","Colonne","color","javascript:bad","completed",false)).andExpect(status().isBadRequest());
 }
 @Test void dueAndPriorityFiltersUseStoredDatesAndCompletionRatherThanColumnNames()throws Exception{
  String id=create("100% API",List.of(member));var update=input("100% API",cid(0),List.of(member));update.put("version",task(id).get("version"));update.put("priority","HIGH");update.put("dueDate",LocalDate.now(ZoneOffset.UTC).minusDays(1).toString());ok("PATCH","/tasks/"+id,owner,update,200);
  mvc.perform(get(root+"/tasks").with(actor(member)).param("due","OVERDUE").param("priority","HIGH").param("search","%")).andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(1));
  var move=new HashMap<>(revision(id));move.put("columnId",cid(2));move.put("position",0);ok("PATCH","/tasks/"+id+"/move",owner,move,200);
  mvc.perform(get(root+"/tasks").with(actor(member)).param("due","OVERDUE")).andExpect(jsonPath("$.totalElements").value(0));
  mvc.perform(get(root+"/tasks").with(actor(member)).param("due","DONE")).andExpect(jsonPath("$.totalElements").value(1));
  update=input("100% API",cid(0),List.of(member));update.put("version",task(id).get("version"));update.put("dueDate",LocalDate.now(ZoneOffset.UTC).plusDays(2).toString());ok("PATCH","/tasks/"+id,owner,update,200);
  mvc.perform(get(root+"/tasks").with(actor(member)).param("due","SOON")).andExpect(jsonPath("$.totalElements").value(1));
 }
 @Test void derivesTaskCreatorFromJwtAndPaginatesCommentsAndActivities()throws Exception{
  var input=input("Auteur vérifié",cid(0),List.of());input.put("createdBy",outsider);ok("POST","/tasks",member,input,201);
  String id=taskList().get(0).get("id").toString();assertEquals(member.toString(),task(id).get("createdBy"));
  for(int i=0;i<3;i++)ok("POST","/tasks/"+id+"/comments",member,Map.of("boardVersion",bv(),"content","Commentaire "+i),201);
  mvc.perform(get(root+"/tasks/"+id+"/comments").with(actor(teammate)).param("size","2").param("page","1")).andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(3)).andExpect(jsonPath("$.totalPages").value(2)).andExpect(jsonPath("$.content.length()").value(1));
  mvc.perform(get(root+"/tasks/"+id+"/activities").with(actor(teammate)).param("size","2")).andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(4)).andExpect(jsonPath("$.totalPages").value(2));
 }
}
