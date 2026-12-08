package org.sid.project_service;
import java.util.UUID;
import org.junit.jupiter.api.*;
import org.sid.project_service.client.WorkspaceClient;
import org.sid.project_service.exception.ProjectException;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.*;
import static org.springframework.test.web.client.response.MockRestResponseCreators.*;
import static org.junit.jupiter.api.Assertions.*;
class WorkspaceClientTests {
 final UUID workspace=UUID.randomUUID(),user=UUID.randomUUID();
 RestClient.Builder builder;MockRestServiceServer server;WorkspaceClient client;
 Jwt token(){return Jwt.withTokenValue("forwarded-jwt").header("alg","RS256").subject(user.toString()).build();}
 @BeforeEach void setup(){builder=RestClient.builder().baseUrl("https://workspace.example");server=MockRestServiceServer.bindTo(builder).build();client=new WorkspaceClient(builder.build());}
 String response(UUID subject){return """
 {"workspaceId":"%s","userId":"%s","workspaceName":"Studio","role":"OWNER","archived":false,"canRead":true,"canManageProjects":true}
 """.formatted(workspace,subject);}
 @Test void forwardsVerifiedBearerAndBindsTheReplyToTheWorkspaceAndActor(){
  server.expect(requestTo("https://workspace.example/internal/workspaces/"+workspace+"/permissions")).andExpect(header("Authorization","Bearer forwarded-jwt")).andRespond(withSuccess(response(user),MediaType.APPLICATION_JSON));
  assertTrue(client.permissions(workspace,token()).canManageProjects());server.verify();
 }
 @Test void rejectsMismatchedIdentity(){server.expect(anything()).andRespond(withSuccess(response(UUID.randomUUID()),MediaType.APPLICATION_JSON));assertEquals(403,assertThrows(ProjectException.class,()->client.permissions(workspace,token())).status());}
 @Test void preservesClientErrorsAndFailsClosedOnUpstreamFailure(){
  for(HttpStatus status:new HttpStatus[]{HttpStatus.FORBIDDEN,HttpStatus.NOT_FOUND,HttpStatus.UNAUTHORIZED,HttpStatus.INTERNAL_SERVER_ERROR}){
   server.reset();server.expect(anything()).andRespond(withStatus(status));
   assertEquals(status.is5xxServerError()?503:status.value(),assertThrows(ProjectException.class,()->client.permissions(workspace,token())).status());
  }
 }

 @Test void listsOnlyAcceptedMembersAndForwardsTheVerifiedBearer(){
  String directory="""
  [{"userId":"%s","displayName":"Personne","email":"person@example.test","role":"MEMBER","status":"ACTIVE","joinedAt":"2026-01-01T10:00:00.123456Z"},
   {"userId":"%s","status":"INVITED"}]
  """.formatted(user,UUID.randomUUID());
  server.expect(requestTo("https://workspace.example/api/workspaces/"+workspace+"/members")).andExpect(header("Authorization","Bearer forwarded-jwt")).andRespond(withSuccess(directory,MediaType.APPLICATION_JSON));
  var people=client.members(workspace,token());assertEquals(1,people.size());assertEquals(user,people.getFirst().userId());assertEquals(java.time.Instant.parse("2026-01-01T10:00:00.123456Z"),people.getFirst().joinedAt());server.verify();
 }
 @Test void refusesIncompleteMembershipIdentityAndDirectoryFailure(){
  server.expect(anything()).andRespond(withSuccess("[{\"userId\":\""+user+"\",\"role\":\"MEMBER\",\"status\":\"ACTIVE\"}]",MediaType.APPLICATION_JSON));
  assertEquals(503,assertThrows(ProjectException.class,()->client.members(workspace,token())).status());
  server.reset();server.expect(anything()).andRespond(withStatus(HttpStatus.SERVICE_UNAVAILABLE));
  assertEquals(503,assertThrows(ProjectException.class,()->client.members(workspace,token())).status());
 }
}
