package org.sid.project_service.client;
import java.net.http.HttpClient;
import java.time.Duration;
import java.util.UUID;
import org.sid.project_service.exception.ProjectException;
import org.slf4j.*;
import org.springframework.beans.factory.annotation.*;
import org.springframework.http.HttpHeaders;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Component;
import org.springframework.web.client.*;
@Component
public class WorkspaceClient {
 private static final Logger log=LoggerFactory.getLogger(WorkspaceClient.class);
 private final RestClient http;
 @Autowired public WorkspaceClient(@Value("${project.workspace-service-url}") String url) {
  var factory=new JdkClientHttpRequestFactory(HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3)).build());
  factory.setReadTimeout(Duration.ofSeconds(5));this.http=RestClient.builder().baseUrl(url).requestFactory(factory).build();
 }
 public WorkspaceClient(RestClient http){this.http=http;}
 public WorkspacePermission permissions(UUID workspaceId,Jwt jwt) {
  try {
   var result=http.get().uri("/internal/workspaces/{id}/permissions",workspaceId).header(HttpHeaders.AUTHORIZATION,"Bearer "+jwt.getTokenValue()).retrieve().body(WorkspacePermission.class);
   if(result==null||!workspaceId.equals(result.workspaceId())||!UUID.fromString(jwt.getSubject()).equals(result.userId())||!result.canRead())throw new ProjectException(403,"Vous n’avez pas accès aux projets de cet espace.");
   return result;
  } catch(RestClientResponseException error) {
   int status=error.getStatusCode().value();
   if(status==404)throw new ProjectException(404,"Cet espace n’existe plus.");
   if(status==403)throw new ProjectException(403,"Vous n’êtes pas membre de cet espace.");
   if(status==401)throw new ProjectException(401,"Votre session a expiré. Reconnectez-vous.");
   throw unavailable(error);
  } catch(RestClientException error){throw unavailable(error);}
 }
 public java.util.List<WorkspacePerson> members(UUID workspaceId,Jwt jwt) {
  try {
   WorkspacePerson[] result=http.get().uri("/api/workspaces/{id}/members",workspaceId).header(HttpHeaders.AUTHORIZATION,"Bearer "+jwt.getTokenValue()).retrieve().body(WorkspacePerson[].class);
   if(result==null||java.util.Arrays.stream(result).anyMatch(java.util.Objects::isNull))throw unavailable(new IllegalStateException("Empty workspace directory"));
   var people=java.util.Arrays.stream(result).filter(person->"ACTIVE".equals(person.status())).toList();
   if(people.stream().anyMatch(person->person.userId()==null||person.joinedAt()==null||person.role()==null))throw unavailable(new IllegalStateException("Invalid workspace directory"));
   return people;
  }catch(RestClientResponseException error){
   int status=error.getStatusCode().value();
   if(status==403)throw new ProjectException(403,"Vous ne pouvez pas consulter les membres de cet espace.");
   if(status==404)throw new ProjectException(404,"Cet espace n’existe plus.");
   if(status==401)throw new ProjectException(401,"Votre session a expiré. Reconnectez-vous.");
   throw unavailable(error);
  }catch(RestClientException error){throw unavailable(error);}
 }
 private ProjectException unavailable(Exception error){log.warn("Workspace authorization unavailable ({})",error.getClass().getSimpleName());return new ProjectException(503,"La vérification des accès est temporairement indisponible. Réessayez.");}
}
