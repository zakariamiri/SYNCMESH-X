package org.sid.project_service.service;
import jakarta.persistence.*;
import java.util.*;
import org.sid.project_service.client.*;
import org.sid.project_service.entity.*;
import org.sid.project_service.exception.ProjectException;
import org.sid.project_service.repository.*;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Component;
@Component
public class KanbanAccess {
 private final WorkspaceClient workspaces;private final ProjectRepository projects;private final ProjectMembershipRepository memberships;
 @PersistenceContext private EntityManager em;
 public KanbanAccess(WorkspaceClient workspaces,ProjectRepository projects,ProjectMembershipRepository memberships){this.workspaces=workspaces;this.projects=projects;this.memberships=memberships;}
 public record Scope(Project project,WorkspacePermission permission,UUID actor,Map<UUID,WorkspacePerson> people) {
  public boolean admin(){return Set.of("OWNER","ADMIN").contains(permission.role());}
  public boolean writable(){return !permission.archived()&&project.getStatus()==ProjectStatus.ACTIVE&&Set.of("OWNER","ADMIN","MEMBER").contains(permission.role());}
  public String actorName(){var person=people.get(actor);return person!=null&&person.displayName()!=null?person.displayName():"Membre MeshX";}
 }
 public Scope require(UUID workspaceId,UUID projectId,Jwt jwt,boolean lock){
  var permission=workspaces.permissions(workspaceId,jwt);UUID actor=UUID.fromString(jwt.getSubject());
  var project=projects.findByIdAndWorkspaceId(projectId,workspaceId).orElseThrow(()->fail(404,"Projet introuvable dans cet espace."));
  // Refresh after obtaining the lock: an archive or membership removal may have committed while waiting.
  if(lock)em.refresh(project,LockModeType.PESSIMISTIC_WRITE);
  boolean admin=Set.of("OWNER","ADMIN").contains(permission.role());
  if(!admin&&(permission.joinedAt()==null||!memberships.existsByProjectIdAndUserIdAndWorkspaceJoinedAt(projectId,actor,permission.joinedAt())))throw fail(403,"Vous n’êtes pas affecté à ce projet.");
  // A single project row serializes initialization and ordering, including two first requests.
  var assigned=new HashMap<UUID,ProjectMembership>();memberships.findAllByProjectId(projectId).forEach(member->assigned.put(member.getUserId(),member));
  var people=new LinkedHashMap<UUID,WorkspacePerson>();
  for(var person:workspaces.members(workspaceId,jwt)){
   var membership=assigned.get(person.userId());
   if(Set.of("OWNER","ADMIN").contains(person.role())||(membership!=null&&membership.getWorkspaceJoinedAt().equals(person.joinedAt())))people.put(person.userId(),person);
  }
  return new Scope(project,permission,actor,people);
 }
 public static ProjectException fail(int status,String message){return new ProjectException(status,message);}
}
