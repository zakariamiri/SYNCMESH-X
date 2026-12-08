package org.sid.project_service;
import com.jayway.jsonpath.JsonPath;
import java.time.Instant;
import java.util.*;
import org.junit.jupiter.api.*;
import org.sid.project_service.client.*;
import org.sid.project_service.entity.*;
import org.sid.project_service.exception.ProjectException;
import org.sid.project_service.repository.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.transaction.annotation.Transactional;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import static org.junit.jupiter.api.Assertions.*;
@SpringBootTest(properties={"spring.config.import=","spring.cloud.config.enabled=false"})
@AutoConfigureMockMvc @ActiveProfiles("test") @Transactional
class ProjectMembershipIntegrationTests {
 @Autowired MockMvc mvc; @Autowired ProjectRepository projects; @Autowired ProjectMembershipRepository assignments;
 @MockitoBean WorkspaceClient workspaces;
 final UUID workspace=UUID.randomUUID(),second=UUID.randomUUID(),owner=UUID.randomUUID(),admin=UUID.randomUUID(),u1=UUID.randomUUID(),u2=UUID.randomUUID(),u3=UUID.randomUUID(),outsider=UUID.randomUUID();
 final Map<UUID,String> roles=new HashMap<>();final Map<UUID,Instant> joined=new HashMap<>();
 boolean archived=false;
 @BeforeEach void setup(){
  roles.put(owner,"OWNER");roles.put(admin,"ADMIN");roles.put(u1,"MEMBER");roles.put(u2,"MEMBER");roles.put(u3,"VIEWER");
  roles.keySet().forEach(id->joined.put(id,Instant.parse("2026-01-01T10:00:00.123456Z")));
  when(workspaces.permissions(any(),any())).thenAnswer(call->{
   UUID id=call.getArgument(0);UUID actor=UUID.fromString(((Jwt)call.getArgument(1)).getSubject());
   if(!id.equals(workspace)&&!id.equals(second))throw new ProjectException(404,"Espace absent");
   if(!roles.containsKey(actor)||id.equals(second)&&!actor.equals(owner))throw new ProjectException(403,"Accès refusé");
   String role=roles.get(actor);return new WorkspacePermission(id,actor,"Équipe",role,archived,true,!archived&&Set.of("OWNER","ADMIN").contains(role),joined.get(actor));
  });
  when(workspaces.members(any(),any())).thenAnswer(call->{
   UUID id=call.getArgument(0);return roles.keySet().stream().filter(user->id.equals(workspace)||user.equals(owner)).map(user->new WorkspacePerson(user,user.equals(owner)?"Propriétaire":"Personne "+user,user+"@example.test",roles.get(user),"ACTIVE",joined.get(user))).toList();
  });
 }
 RequestPostProcessor actor(UUID id){return jwt().jwt(token->token.subject(id.toString()));}
 String base(UUID id){return "/api/workspaces/"+id+"/projects";}
 String path(Project project){return base(project.getWorkspaceId())+"/"+project.getId();}
 Project create(UUID id,String name){return projects.saveAndFlush(new Project(id,name,"",owner,"Owner"));}
 String version(Project project){return "{\"version\":"+project.getVersion()+"}";}
 void assign(Project project,UUID user)throws Exception {
  mvc.perform(post(path(project)+"/members").with(actor(owner)).contentType("application/json").content("{\"userId\":\""+user+"\",\"version\":"+project.getVersion()+"}")).andExpect(status().isOk());
 }
 @Test void distinctTeamsFilterListsCountsDetailsAndPagination()throws Exception {
  var p1=create(workspace,"Projet 1");var p2=create(workspace,"Projet 2");var p3=create(second,"Autre espace");
  assign(p1,u1);assign(p1,u2);assign(p2,u3);assign(p2,u2);
  mvc.perform(get(base(workspace)).with(actor(u1))).andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(1)).andExpect(jsonPath("$.content[0].id").value(p1.getId().toString()));
  mvc.perform(get(base(workspace)).with(actor(u2)).param("size","1")).andExpect(jsonPath("$.totalElements").value(2)).andExpect(jsonPath("$.totalPages").value(2));
  mvc.perform(get(base(workspace)).with(actor(u3))).andExpect(jsonPath("$.totalElements").value(1)).andExpect(jsonPath("$.content[0].id").value(p2.getId().toString()));
  mvc.perform(get(path(p1)).with(actor(u1))).andExpect(status().isOk());
  mvc.perform(get(path(p2)).with(actor(u1))).andExpect(status().isForbidden());
  mvc.perform(get(base(second)+"/"+p1.getId()).with(actor(owner))).andExpect(status().isNotFound());
  mvc.perform(get(path(p3)).with(actor(u2))).andExpect(status().isForbidden());
  mvc.perform(get(base(workspace)).with(actor(admin))).andExpect(jsonPath("$.totalElements").value(2));
  mvc.perform(get(path(p2)+"/members").with(actor(admin))).andExpect(status().isOk()).andExpect(jsonPath("$.people.length()").value(5));
 }
 @Test void removalAffectsOnlyOneProjectAndReadAccessIsImmediatelyRevoked()throws Exception {
  var p1=create(workspace,"Premier");var p2=create(workspace,"Deuxième");assign(p1,u2);assign(p2,u2);
  mvc.perform(delete(path(p1)+"/members/"+u2).with(actor(owner)).contentType("application/json").content(version(p1))).andExpect(status().isOk());
  mvc.perform(get(path(p1)).with(actor(u2))).andExpect(status().isForbidden());
  mvc.perform(get(path(p2)).with(actor(u2))).andExpect(status().isOk());
  mvc.perform(get(base(workspace)).with(actor(u2))).andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(1));
  assertEquals(1,assignments.count());assertTrue(roles.containsKey(u2));
 }
 @Test void onlySpaceAdministratorsManageTeamsAndOnlyAcceptedSpaceMembersCanBeAssigned()throws Exception {
  var project=create(workspace,"Projet");assign(project,u1);
  for(UUID reader:List.of(u1,u3,outsider)){
   mvc.perform(get(path(project)+"/members").with(actor(reader))).andExpect(status().isForbidden());
   mvc.perform(post(path(project)+"/members").with(actor(reader)).contentType("application/json").content("{\"userId\":\""+u2+"\",\"version\":1}")).andExpect(status().isForbidden());
   mvc.perform(delete(path(project)+"/members/"+u1).with(actor(reader)).contentType("application/json").content(version(project))).andExpect(status().isForbidden());
  }
  mvc.perform(post(path(project)+"/members").with(actor(owner)).contentType("application/json").content("{\"userId\":\""+outsider+"\",\"version\":1}")).andExpect(status().isBadRequest());
  mvc.perform(post(base(second)+"/"+create(second,"Second").getId()+"/members").with(actor(owner)).contentType("application/json").content("{\"userId\":\""+u2+"\",\"version\":0}")).andExpect(status().isBadRequest());
  mvc.perform(post(path(project)+"/members").with(actor(admin)).contentType("application/json").content("{\"userId\":\""+u2+"\",\"version\":1}")).andExpect(status().isOk());
  assertEquals(2,assignments.count());
 }
 @Test void staleVersionsCannotOverwriteAssignmentsAndRepeatedAssignmentIsIdempotent()throws Exception {
  var project=create(workspace,"Projet");assign(project,u1);assertEquals(1L,project.getVersion());
  assign(project,u1);assertEquals(1L,project.getVersion());assertEquals(1,assignments.count());
  mvc.perform(post(path(project)+"/members").with(actor(owner)).contentType("application/json").content("{\"userId\":\""+u2+"\",\"version\":0}")).andExpect(status().isConflict());
  mvc.perform(delete(path(project)+"/members/"+u1).with(actor(owner)).contentType("application/json").content("{\"version\":0}")).andExpect(status().isConflict());
  assertEquals(1,assignments.count());
  mvc.perform(post(path(project)+"/members").with(actor(owner)).contentType("application/json").content("{\"version\":1}")).andExpect(status().isBadRequest());
 }
 @Test void leavingAndRejoiningTheSpaceDoesNotResurrectOldAssignments()throws Exception {
  var project=create(workspace,"Projet");assign(project,u1);
  roles.remove(u1);mvc.perform(get(path(project)).with(actor(u1))).andExpect(status().isForbidden());
  roles.put(u1,"MEMBER");joined.put(u1,Instant.parse("2026-02-01T10:00:00.123456Z"));
  mvc.perform(get(path(project)).with(actor(u1))).andExpect(status().isForbidden());
  mvc.perform(get(base(workspace)).with(actor(u1))).andExpect(jsonPath("$.totalElements").value(0));
  String team=mvc.perform(get(path(project)+"/members").with(actor(owner))).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
  List<Boolean> current=JsonPath.read(team,"$.people[?(@.userId == '"+u1+"')].assigned");assertEquals(List.of(false),current);
  assign(project,u1);mvc.perform(get(path(project)).with(actor(u1))).andExpect(status().isOk());assertEquals(1,assignments.count());
 }
 @Test void archivedProjectsAndSpacesBlockAssignmentWrites()throws Exception {
  var project=create(workspace,"Projet");assign(project,u1);
  project.archive(true);projects.saveAndFlush(project);
  mvc.perform(post(path(project)+"/members").with(actor(owner)).contentType("application/json").content("{\"userId\":\""+u2+"\",\"version\":"+project.getVersion()+"}")).andExpect(status().isConflict());
  mvc.perform(delete(path(project)+"/members/"+u1).with(actor(owner)).contentType("application/json").content(version(project))).andExpect(status().isConflict());
  archived=true;
  mvc.perform(post(path(project)+"/members").with(actor(owner)).contentType("application/json").content("{\"userId\":\""+u2+"\",\"version\":"+project.getVersion()+"}")).andExpect(status().isConflict());
 }
 @Test void missingMembershipGenerationAndWorkspaceFailuresDenyAccess()throws Exception {
  var project=create(workspace,"Projet");assign(project,u1);joined.put(u1,null);
  mvc.perform(get(base(workspace)).with(actor(u1))).andExpect(status().isServiceUnavailable());
  mvc.perform(get(path(project)).with(actor(u1))).andExpect(status().isServiceUnavailable());
  doThrow(new ProjectException(503,"Indisponible")).when(workspaces).members(any(),any());
  mvc.perform(post(path(project)+"/members").with(actor(owner)).contentType("application/json").content("{\"userId\":\""+u2+"\",\"version\":"+project.getVersion()+"}")).andExpect(status().isServiceUnavailable());
  assertEquals(1,assignments.count());
 }

 @Test void cardTeamsUseRealAssignmentsAndNeverMixProjectsOrIncludeTheCreatorAutomatically()throws Exception {
  var p1=create(workspace,"Premier");var p2=create(workspace,"Deuxième");assign(p1,u1);assign(p1,u2);assign(p2,u2);assign(p2,u3);
  clearInvocations(workspaces);
  String json=mvc.perform(get(base(workspace)).with(actor(owner))).andExpect(status().isOk())
   .andExpect(jsonPath("$.teams['"+p1.getId()+"'].totalMembers").value(2)).andExpect(jsonPath("$.teams['"+p2.getId()+"'].totalMembers").value(2)).andReturn().getResponse().getContentAsString();
  List<String> first=JsonPath.read(json,"$.teams['"+p1.getId()+"'].members[*].userId");assertEquals(Set.of(u1.toString(),u2.toString()),new HashSet<>(first));assertFalse(first.contains(owner.toString()));
  verify(workspaces,times(1)).members(eq(workspace),any());
  mvc.perform(get(base(workspace)).with(actor(u1))).andExpect(status().isOk()).andExpect(jsonPath("$.teams['"+p1.getId()+"'].totalMembers").value(2)).andExpect(jsonPath("$.teams['"+p2.getId()+"']").doesNotExist());
  joined.put(u2,Instant.parse("2026-03-01T10:00:00Z"));
  mvc.perform(get(base(workspace)).with(actor(owner))).andExpect(jsonPath("$.teams['"+p1.getId()+"'].totalMembers").value(1));
 }
 @Test void cardTeamsLimitAvatarPreviewAndKeepTheExactTotal()throws Exception {
  var project=create(workspace,"Équipe");assign(project,u1);assign(project,u2);assign(project,u3);
  for(int index=0;index<2;index++){var extra=UUID.randomUUID();roles.put(extra,"MEMBER");joined.put(extra,Instant.EPOCH);assign(project,extra);}
  mvc.perform(get(base(workspace)).with(actor(owner))).andExpect(status().isOk()).andExpect(jsonPath("$.teams['"+project.getId()+"'].totalMembers").value(5)).andExpect(jsonPath("$.teams['"+project.getId()+"'].members.length()").value(3)).andExpect(jsonPath("$.teams['"+project.getId()+"'].members[0].email").doesNotExist());
 }
}
