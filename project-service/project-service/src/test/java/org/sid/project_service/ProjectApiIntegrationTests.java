package org.sid.project_service;
import com.jayway.jsonpath.JsonPath;
import java.util.*;
import org.junit.jupiter.api.*;
import org.sid.project_service.client.*;
import org.sid.project_service.exception.ProjectException;
import org.sid.project_service.repository.ProjectRepository;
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
class ProjectApiIntegrationTests {
 @Autowired MockMvc mvc;@Autowired ProjectRepository projects;@MockitoBean WorkspaceClient workspaces;
 final UUID owner=UUID.randomUUID(),other=UUID.randomUUID(),workspace=UUID.randomUUID(),second=UUID.randomUUID();
 String role="OWNER";boolean archived=false;
 @BeforeEach void permissions(){when(workspaces.permissions(any(),any())).thenAnswer(call->{UUID id=call.getArgument(0);Jwt token=call.getArgument(1);if(!id.equals(workspace)&&!id.equals(second))throw new ProjectException(404,"Espace absent");if(!token.getSubject().equals(owner.toString()))throw new ProjectException(403,"Accès refusé");return new WorkspacePermission(id,owner,"Équipe",role,archived,true,!archived&&Set.of("OWNER","ADMIN").contains(role),java.time.Instant.EPOCH);});}
 RequestPostProcessor actor(){return jwt().jwt(token->token.subject(owner.toString()).claim("user_metadata",Map.of("full_name","Créateur Test")));}
 String url(UUID id){return "/api/workspaces/"+id+"/projects";}
 String create(UUID id,String name)throws Exception {return mvc.perform(post(url(id)).with(actor()).contentType("application/json").content("{\"name\":\""+name+"\",\"description\":\"Description\",\"createdBy\":\""+other+"\"}")).andExpect(status().isCreated()).andExpect(jsonPath("$.createdBy").value(owner.toString())).andExpect(jsonPath("$.creatorName").value("Créateur Test")).andExpect(jsonPath("$.version").value(0)).andReturn().getResponse().getContentAsString();}
 String id(String json){return JsonPath.read(json,"$.id");}
 String version(long version){return "{\"version\":"+version+"}";}
 @Test void isolatesWorkspacesAndPaginatesPersistsAndReadsDetails()throws Exception {
  String first=id(create(workspace,"Alpha"));create(workspace,"Beta");create(second,"Gamma");
  mvc.perform(get(url(workspace)).with(actor()).param("size","1").param("sort","name,asc")).andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(2)).andExpect(jsonPath("$.totalPages").value(2)).andExpect(jsonPath("$.content[0].name").value("Alpha"));
  mvc.perform(get(url(workspace)).with(actor()).param("page","1").param("size","1").param("sort","name,asc")).andExpect(jsonPath("$.content[0].name").value("Beta"));
  mvc.perform(get(url(second)).with(actor())).andExpect(jsonPath("$.totalElements").value(1)).andExpect(jsonPath("$.content[0].name").value("Gamma"));
  mvc.perform(get(url(workspace)+"/"+first).with(actor())).andExpect(status().isOk()).andExpect(jsonPath("$.workspaceId").value(workspace.toString()));
  mvc.perform(get(url(second)+"/"+first).with(actor())).andExpect(status().isNotFound());
  assertEquals(3,projects.count());
 }
 @Test @Transactional(propagation=org.springframework.transaction.annotation.Propagation.NOT_SUPPORTED)
 void persistsAcrossIndependentRequests()throws Exception {
  String projectId=null;
  try {
   projectId=id(create(workspace,"Persisted project"));
   mvc.perform(get(url(workspace)+"/"+projectId).with(actor())).andExpect(status().isOk())
    .andExpect(jsonPath("$.name").value("Persisted project"));
   mvc.perform(get(url(workspace)).with(actor())).andExpect(status().isOk())
    .andExpect(jsonPath("$.content[0].id").value(projectId));
  } finally { if(projectId!=null)projects.deleteById(UUID.fromString(projectId)); }
 }
 @Test void validatesInputAndQueryParameters()throws Exception {
  for(String name:List.of(" ","a".repeat(121)))mvc.perform(post(url(workspace)).with(actor()).contentType("application/json").content("{\"name\":\""+name+"\"}")).andExpect(status().isBadRequest());
  mvc.perform(get(url(workspace)).with(actor()).param("size","101")).andExpect(status().isBadRequest());
  mvc.perform(get(url(workspace)).with(actor()).param("page","-1")).andExpect(status().isBadRequest());
  mvc.perform(get(url(workspace)).with(actor()).param("sort","workspaceId,asc")).andExpect(status().isBadRequest());
  mvc.perform(get(url(workspace)).with(actor()).param("status","INVALID")).andExpect(status().isBadRequest());
 }
 @Test void searchesLiteralNamesWithoutWildcards()throws Exception {
  create(workspace,"100% Mesh");create(workspace,"Other");
  mvc.perform(get(url(workspace)).with(actor()).param("search","%")).andExpect(jsonPath("$.totalElements").value(1));
  mvc.perform(get(url(workspace)).with(actor()).param("search","MESH")).andExpect(jsonPath("$.content[0].name").value("100% Mesh"));
 }
 @Test void updatesWithConcurrencyAndSupportsPartialChanges()throws Exception {
  String target=url(workspace)+"/"+id(create(workspace,"Initial"));
  mvc.perform(patch(target).with(actor()).contentType("application/json").content("{\"name\":\"Nouveau\",\"description\":\"\",\"version\":0}")).andExpect(status().isOk()).andExpect(jsonPath("$.name").value("Nouveau")).andExpect(jsonPath("$.version").value(1));
  mvc.perform(patch(target).with(actor()).contentType("application/json").content("{\"name\":\"Ancien\",\"version\":0}")).andExpect(status().isConflict());
  mvc.perform(patch(target).with(actor()).contentType("application/json").content("{\"description\":\"Suite\",\"version\":1}")).andExpect(status().isOk()).andExpect(jsonPath("$.name").value("Nouveau"));
  mvc.perform(patch(target).with(actor()).contentType("application/json").content("{\"name\":\" \",\"version\":2}")).andExpect(status().isBadRequest());
 }
 @Test void archivesRestoresAndProtectsVersions()throws Exception {
  String target=url(workspace)+"/"+id(create(workspace,"Archive"));
  mvc.perform(patch(target+"/archive").with(actor()).contentType("application/json").content(version(0))).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("ARCHIVED"));
  mvc.perform(get(url(workspace)).with(actor())).andExpect(jsonPath("$.totalElements").value(0));
  mvc.perform(get(url(workspace)).with(actor()).param("status","ARCHIVED")).andExpect(jsonPath("$.totalElements").value(1));
  mvc.perform(patch(target).with(actor()).contentType("application/json").content("{\"name\":\"Edit\",\"version\":1}")).andExpect(status().isConflict());
  mvc.perform(patch(target+"/restore").with(actor()).contentType("application/json").content(version(0))).andExpect(status().isConflict());
  mvc.perform(patch(target+"/restore").with(actor()).contentType("application/json").content(version(1))).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("ACTIVE"));
 }
 @Test void deniesOutsidersAndMissingWorkspacesAndRequiresAuthentication()throws Exception {
  mvc.perform(get(url(workspace))).andExpect(status().isUnauthorized());
  mvc.perform(get(url(workspace)).with(jwt().jwt(token->token.subject(other.toString())))).andExpect(status().isForbidden());
  mvc.perform(post(url(UUID.randomUUID())).with(actor()).contentType("application/json").content("{\"name\":\"Projet\"}")).andExpect(status().isNotFound());
 }
 @Test void readOnlyMembersCannotMutateAndAdminsCanManage()throws Exception {
  String target=url(workspace)+"/"+id(create(workspace,"Protected"));
  for(String current:List.of("MEMBER","VIEWER")){role=current;
   mvc.perform(get(url(workspace)).with(actor())).andExpect(status().isOk()).andExpect(jsonPath("$.canManage").value(false));
   mvc.perform(post(url(workspace)).with(actor()).contentType("application/json").content("{\"name\":\"Denied\"}")).andExpect(status().isForbidden());
   mvc.perform(patch(target+"/archive").with(actor()).contentType("application/json").content(version(0))).andExpect(status().isForbidden());
   mvc.perform(patch(target).with(actor()).contentType("application/json").content("{\"name\":\"Denied\",\"version\":0}")).andExpect(status().isForbidden());
  }
  role="ADMIN";create(workspace,"Admin project");
  mvc.perform(delete(target).with(actor())).andExpect(status().isForbidden());
 }
 @Test void archivedWorkspaceBlocksWritesAndDeletionNeverRemovesData()throws Exception {
  String target=url(workspace)+"/"+id(create(workspace,"Keep"));
  mvc.perform(delete(target).with(actor())).andExpect(status().isConflict());assertEquals(1,projects.count());
  archived=true;
  mvc.perform(get(url(workspace)).with(actor())).andExpect(status().isOk()).andExpect(jsonPath("$.workspaceArchived").value(true));
  mvc.perform(post(url(workspace)).with(actor()).contentType("application/json").content("{\"name\":\"Denied\"}")).andExpect(status().isConflict());
 }
 @Test void failsClosedWhenWorkspaceServiceIsUnavailable()throws Exception {
  doThrow(new ProjectException(503,"Service indisponible")).when(workspaces).permissions(any(),any());
  mvc.perform(get(url(workspace)).with(actor())).andExpect(status().isServiceUnavailable());
  mvc.perform(post(url(workspace)).with(actor()).contentType("application/json").content("{\"name\":\"Denied\"}")).andExpect(status().isServiceUnavailable());assertEquals(0,projects.count());
 }

 @Test void persistsManualProgressValidatesBoundsAndDoesNotInventAValue()throws Exception {
  String target=url(workspace)+"/"+id(create(workspace,"Progression"));
  mvc.perform(get(target).with(actor())).andExpect(status().isOk()).andExpect(jsonPath("$.progress").isEmpty());
  mvc.perform(patch(target).with(actor()).contentType("application/json").content("{\"progress\":72,\"version\":0}")).andExpect(status().isOk()).andExpect(jsonPath("$.progress").value(72)).andExpect(jsonPath("$.version").value(1));
  mvc.perform(get(target).with(actor())).andExpect(jsonPath("$.progress").value(72));
  mvc.perform(patch(target).with(actor()).contentType("application/json").content("{\"name\":\"Renommé\",\"version\":1}")).andExpect(status().isOk()).andExpect(jsonPath("$.progress").value(72));
  for(int invalid:List.of(-1,101))mvc.perform(patch(target).with(actor()).contentType("application/json").content("{\"progress\":"+invalid+",\"version\":2}")).andExpect(status().isBadRequest());
  mvc.perform(patch(target).with(actor()).contentType("application/json").content("{\"progress\":20,\"clearProgress\":true,\"version\":2}")).andExpect(status().isBadRequest());
  mvc.perform(patch(target).with(actor()).contentType("application/json").content("{\"clearProgress\":true,\"version\":2}")).andExpect(status().isOk()).andExpect(jsonPath("$.progress").isEmpty());
  mvc.perform(patch(target).with(actor()).contentType("application/json").content("{\"progress\":100,\"version\":2}")).andExpect(status().isConflict());
  mvc.perform(patch(target).with(actor()).contentType("application/json").content("{\"progress\":100,\"version\":3}")).andExpect(status().isOk()).andExpect(jsonPath("$.progress").value(100));
  mvc.perform(patch(target).with(actor()).contentType("application/json").content("{\"progress\":0,\"version\":4}")).andExpect(status().isOk()).andExpect(jsonPath("$.progress").value(0));
  role="MEMBER";mvc.perform(patch(target).with(actor()).contentType("application/json").content("{\"progress\":50,\"version\":5}")).andExpect(status().isForbidden());
 }
 @Test void acceptsInitialProgressAndRejectsAnOutOfRangeCreation()throws Exception {
  mvc.perform(post(url(workspace)).with(actor()).contentType("application/json").content("{\"name\":\"Projet suivi\",\"progress\":25}")).andExpect(status().isCreated()).andExpect(jsonPath("$.progress").value(25));
  mvc.perform(post(url(workspace)).with(actor()).contentType("application/json").content("{\"name\":\"Invalide\",\"progress\":101}")).andExpect(status().isBadRequest());
 }
}
