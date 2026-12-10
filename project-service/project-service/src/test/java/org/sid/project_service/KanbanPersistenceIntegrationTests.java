package org.sid.project_service;
import com.jayway.jsonpath.JsonPath;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.*;
import org.junit.jupiter.api.*;
import org.sid.project_service.client.*;
import org.sid.project_service.entity.Project;
import org.sid.project_service.repository.ProjectRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import static org.junit.jupiter.api.Assertions.*;
/** No enclosing test transaction: each HTTP request commits, just as it does at runtime. */
@SpringBootTest(properties={"spring.config.import=","spring.cloud.config.enabled=false"}) @AutoConfigureMockMvc @ActiveProfiles("test")
class KanbanPersistenceIntegrationTests {
 @Autowired MockMvc mvc;@Autowired ProjectRepository projects;@Autowired JdbcTemplate db;@MockitoBean WorkspaceClient workspaces;
 UUID workspace,project,owner;String root;
 @BeforeEach void setup(){
  workspace=UUID.randomUUID();owner=UUID.randomUUID();project=projects.saveAndFlush(new Project(workspace,"Persistence check","",owner,"Test")).getId();root="/api/workspaces/"+workspace+"/projects/"+project+"/kanban";
  when(workspaces.permissions(eq(workspace),any())).thenReturn(new WorkspacePermission(workspace,owner,"Équipe","OWNER",false,true,true,Instant.EPOCH));
  when(workspaces.members(eq(workspace),any())).thenReturn(List.of(new WorkspacePerson(owner,"Test","test@example.test","OWNER","ACTIVE",Instant.EPOCH)));
 }
 @AfterEach void clean(){
  // Only the randomly created test project, in FK order.
  for(String child:List.of("task_labels","task_resources","task_comments","task_activities","task_assignees"))db.update("delete from project."+child+" where task_id in (select id from project.tasks where project_id=?)",project);
  db.update("delete from project.kanban_outbox where project_id=?",project);db.update("delete from project.tasks where project_id=?",project);
  db.update("delete from project.board_columns where board_id in (select id from project.boards where project_id=?)",project);db.update("delete from project.boards where project_id=?",project);projects.deleteById(project);
 }
 String getBoard()throws Exception{return mvc.perform(get(root).with(jwt().jwt(j->j.subject(owner.toString())))).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();}
 @Test void simultaneousInitializationCommitsOneBoardWithoutDuplicateColumns()throws Exception {
  try(var pool=Executors.newFixedThreadPool(2)){
   var start=new CountDownLatch(1);Callable<String> request=()->{start.await();return getBoard();};var first=pool.submit(request);var second=pool.submit(request);start.countDown();
   assertEquals((String)JsonPath.read(first.get(20,TimeUnit.SECONDS),"$.id"),(String)JsonPath.read(second.get(20,TimeUnit.SECONDS),"$.id"));
   assertEquals(1,db.queryForObject("select count(*) from project.boards where project_id=?",Integer.class,project));
   assertEquals(3,db.queryForObject("select count(*) from project.board_columns where board_id in(select id from project.boards where project_id=?)",Integer.class,project));
  }
 }
 @Test void tasksPersistBetweenRequestsAndConcurrentEditsProduceOneConflict()throws Exception {
  String board=getBoard(),column=JsonPath.read(board,"$.columns[0].id");
  String input="{\"boardVersion\":0,\"columnId\":\""+column+"\",\"title\":\"Persistée\",\"description\":\"\",\"priority\":\"MEDIUM\"}";
  String created=mvc.perform(post(root+"/tasks").with(jwt().jwt(j->j.subject(owner.toString()))).contentType("application/json").content(input)).andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
  String id=JsonPath.read(created,"$.tasks[0].id");assertEquals(id,(String)JsonPath.read(getBoard(),"$.tasks[0].id"));
  try(var pool=Executors.newFixedThreadPool(2)){
   var start=new CountDownLatch(1);
   Callable<Integer> edit=()->{start.await();return mvc.perform(patch(root+"/tasks/"+id).with(jwt().jwt(j->j.subject(owner.toString()))).contentType("application/json").content("{\"boardVersion\":1,\"version\":0,\"columnId\":\""+column+"\",\"title\":\"Modifiée\",\"description\":\"Persistée\",\"priority\":\"HIGH\"}")).andReturn().getResponse().getStatus();};
   var first=pool.submit(edit);var second=pool.submit(edit);start.countDown();var statuses=new ArrayList<>(List.of(first.get(20,TimeUnit.SECONDS),second.get(20,TimeUnit.SECONDS)));Collections.sort(statuses);assertEquals(List.of(200,409),statuses);
  }
  String persisted=getBoard();assertEquals("Modifiée",(String)JsonPath.read(persisted,"$.tasks[0].title"));assertEquals(2,((Number)JsonPath.read(persisted,"$.version")).intValue());
 }
}
