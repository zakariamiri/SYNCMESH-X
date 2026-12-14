package org.sid.project_service.service.impl;
import java.util.*;
import org.sid.project_service.client.*;
import org.sid.project_service.dto.*;
import org.sid.project_service.entity.*;
import org.sid.project_service.exception.ProjectException;
import org.sid.project_service.repository.ProjectRepository;
import org.sid.project_service.repository.ProjectMembershipRepository;
import org.sid.project_service.service.ProjectService;
import org.slf4j.*;
import org.springframework.data.domain.*;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
@Service @Transactional
public class ProjectServiceImpl implements ProjectService {
 private static final Logger log=LoggerFactory.getLogger(ProjectServiceImpl.class);
 private final ProjectRepository projects;private final WorkspaceClient workspaces;private final ProjectMembershipRepository memberships;
 public ProjectServiceImpl(ProjectRepository projects,WorkspaceClient workspaces,ProjectMembershipRepository memberships){this.projects=projects;this.workspaces=workspaces;this.memberships=memberships;}
 @Transactional(readOnly=true)
 public ProjectPage list(UUID workspaceId,Jwt actor,String search,ProjectStatus status,int page,int size,String sort){
  var permission=workspaces.permissions(workspaceId,actor);
  String[] sorting=sort.split(",",-1);
  if(sorting.length!=2||!Set.of("createdAt","updatedAt","name").contains(sorting[0])||!Set.of("asc","desc").contains(sorting[1]))throw fail(400,"Choisissez un tri par nom, date de création ou de modification.");
  if(page<0||size<1||size>100||search.length()>120)throw fail(400,"Paramètres de recherche invalides.");
  String term=escape(search.strip().toLowerCase(Locale.ROOT));
  Specification<Project> scope=(root,query,cb)->cb.and(cb.equal(root.get("workspaceId"),workspaceId),cb.equal(root.get("status"),status),cb.like(cb.lower(root.get("name")),"%"+term+"%",'!'));
  if(!administrator(permission)) {
   var joinedAt=membershipGeneration(permission);
   Specification<Project> assigned=(root,query,cb)->{
    var subquery=query.subquery(Integer.class);var membership=subquery.from(ProjectMembership.class);
    subquery.select(cb.literal(1)).where(cb.equal(membership.get("projectId"),root.get("id")),cb.equal(membership.get("userId"),UUID.fromString(actor.getSubject())),cb.equal(membership.get("workspaceJoinedAt"),joinedAt));
    return cb.exists(subquery);
   };
   scope=scope.and(assigned);
  }
  var result=projects.findAll(scope,PageRequest.of(page,size,Sort.by(Sort.Direction.fromString(sorting[1]),sorting[0]).and(Sort.by("id"))));
  return new ProjectPage(result.getContent().stream().map(project->response(project,permission)).toList(),result.getNumber(),result.getSize(),result.getTotalElements(),result.getTotalPages(),permission.canManageProjects(),permission.archived(),previews(workspaceId,actor,result.getContent()));
 }
 private Map<UUID,ProjectTeamPreview> previews(UUID workspaceId,Jwt actor,List<Project> page){
  if(page.isEmpty())return Map.of();
  var directory=new HashMap<UUID,WorkspacePerson>();workspaces.members(workspaceId,actor).forEach(person->directory.put(person.userId(),person));
  var groups=new HashMap<UUID,List<ProjectParticipantPreview>>();page.forEach(project->groups.put(project.getId(),new ArrayList<>()));
  for(var assignment:memberships.findAllByProjectIdIn(groups.keySet())){
   var person=directory.get(assignment.getUserId());
   if(person!=null&&assignment.getWorkspaceJoinedAt().equals(person.joinedAt()))groups.get(assignment.getProjectId()).add(new ProjectParticipantPreview(person.userId(),person.displayName()==null||person.displayName().isBlank()?"Membre MeshX":person.displayName(),person.avatarUrl()));
  }
  var result=new HashMap<UUID,ProjectTeamPreview>();groups.forEach((projectId,people)->{
   people.sort(Comparator.comparing(ProjectParticipantPreview::displayName,String.CASE_INSENSITIVE_ORDER).thenComparing(ProjectParticipantPreview::userId));
   result.put(projectId,new ProjectTeamPreview(people.size(),people.stream().limit(3).toList()));
  });return result;
 }
 private String escape(String value){
  return value.replace("!","!!").replace("%","!%").replace("_","!_");
 }
 public ProjectResponse create(UUID workspaceId,Jwt actor,CreateProjectRequest request){
  var permission=workspaces.permissions(workspaceId,actor);manage(permission);
  var project=new Project(workspaceId,request.name(),request.description(),UUID.fromString(actor.getSubject()),creator(actor));
  project.updateProgress(request.progress());
  projects.saveAndFlush(project);
  log.info("Created project={} workspace={} actor={}",project.getId(),workspaceId,actor.getSubject());
  return response(project,permission);
 }
 @Transactional(readOnly=true)
 public ProjectResponse get(UUID workspaceId,UUID projectId,Jwt actor){var permission=workspaces.permissions(workspaceId,actor);var project=find(workspaceId,projectId);read(project,permission,actor);return response(project,permission);}
 @Transactional(readOnly=true)
 public ProjectResponse getForAccessCheck(UUID projectId,Jwt actor){var project=projects.findById(projectId).orElseThrow(()->fail(404,"Projet introuvable."));var permission=workspaces.permissions(project.getWorkspaceId(),actor);read(project,permission,actor);return response(project,permission);}
 public ProjectResponse update(UUID workspaceId,UUID projectId,Jwt actor,UpdateProjectRequest request){
  var permission=workspaces.permissions(workspaceId,actor);manage(permission);var project=find(workspaceId,projectId);version(project,request.version());
  if(project.getStatus()==ProjectStatus.ARCHIVED)throw fail(409,"Restaurez ce projet avant de le modifier.");
  if(request.name()==null&&request.description()==null&&request.progress()==null&&!Boolean.TRUE.equals(request.clearProgress()))throw fail(400,"Indiquez un nom, une description ou une progression à modifier.");
  if(Boolean.TRUE.equals(request.clearProgress())&&request.progress()!=null)throw fail(400,"Indiquez une progression ou effacez-la, pas les deux.");
  project.revise(request.name(),request.description());if(request.progress()!=null||Boolean.TRUE.equals(request.clearProgress()))project.updateProgress(request.progress());projects.saveAndFlush(project);return response(project,permission);
 }
 public ProjectResponse archive(UUID workspaceId,UUID projectId,Jwt actor,ProjectVersionRequest request,boolean archived){
  var permission=workspaces.permissions(workspaceId,actor);manage(permission);var project=find(workspaceId,projectId);version(project,request.version());
  project.archive(archived);projects.saveAndFlush(project);log.info("{} project={} workspace={} actor={}",archived?"Archived":"Restored",projectId,workspaceId,actor.getSubject());return response(project,permission);
 }
 public void delete(UUID workspaceId,UUID projectId,Jwt actor){
  var permission=workspaces.permissions(workspaceId,actor);manage(permission);find(workspaceId,projectId);
  if(!"OWNER".equals(permission.role()))throw fail(403,"Cette action est réservée au propriétaire.");
  throw fail(409,"La suppression définitive est désactivée pour préserver les ressources associées. Archivez le projet.");
 }
 @Transactional(readOnly=true)
 public ProjectTeamResponse members(UUID workspaceId,UUID projectId,Jwt actor){
  var permission=workspaces.permissions(workspaceId,actor);administratorOnly(permission);
  var people=workspaces.members(workspaceId,actor);
  return team(find(workspaceId,projectId),permission,people);
 }
 public ProjectTeamResponse assign(UUID workspaceId,UUID projectId,Jwt actor,AssignProjectMemberRequest request){
  var permission=workspaces.permissions(workspaceId,actor);manage(permission);
  var people=workspaces.members(workspaceId,actor);
  var person=people.stream().filter(candidate->candidate.userId().equals(request.userId())).findFirst().orElseThrow(()->fail(400,"Cette personne doit d’abord rejoindre cet espace avant d’être affectée au projet."));
  var project=find(workspaceId,projectId);editableAssignments(project);version(project,request.version());
  var membership=memberships.findByProjectIdAndUserId(projectId,person.userId()).orElse(null);
  if(membership==null)membership=new ProjectMembership(projectId,person.userId(),person.joinedAt(),UUID.fromString(actor.getSubject()));
  else if(membership.getWorkspaceJoinedAt().equals(person.joinedAt()))return team(project,permission,people);
  else membership.assign(person.joinedAt(),UUID.fromString(actor.getSubject()));
  memberships.save(membership);project.touch();projects.saveAndFlush(project);
  log.info("Assigned user={} project={} workspace={} actor={}",person.userId(),projectId,workspaceId,actor.getSubject());
  return team(project,permission,people);
 }
 public ProjectTeamResponse removeMember(UUID workspaceId,UUID projectId,UUID userId,Jwt actor,ProjectVersionRequest request){
  var permission=workspaces.permissions(workspaceId,actor);manage(permission);var people=workspaces.members(workspaceId,actor);
  var project=find(workspaceId,projectId);editableAssignments(project);version(project,request.version());
  var membership=memberships.findByProjectIdAndUserId(projectId,userId).orElseThrow(()->fail(404,"Cette personne n’est pas affectée à ce projet."));
  memberships.delete(membership);project.touch();projects.saveAndFlush(project);
  log.info("Unassigned user={} project={} workspace={} actor={}",userId,projectId,workspaceId,actor.getSubject());
  return team(project,permission,people);
 }
 private ProjectTeamResponse team(Project project,WorkspacePermission permission,java.util.List<WorkspacePerson> people){
  var assigned=new HashMap<UUID,ProjectMembership>();memberships.findAllByProjectId(project.getId()).forEach(member->assigned.put(member.getUserId(),member));
  var result=people.stream().map(person->{var member=assigned.get(person.userId());boolean current=member!=null&&member.getWorkspaceJoinedAt().equals(person.joinedAt());
   return new ProjectMemberResponse(person.userId(),person.displayName(),person.email(),person.role(),current,current?member.getAssignedAt():null,"OWNER".equals(person.role())||"ADMIN".equals(person.role()),person.avatarUrl());}).sorted(Comparator.comparing(person->person.displayName()==null?"":person.displayName(),String.CASE_INSENSITIVE_ORDER)).toList();
  return new ProjectTeamResponse(response(project,permission),result);
 }
 private boolean administrator(WorkspacePermission permission){return "OWNER".equals(permission.role())||"ADMIN".equals(permission.role());}
 private void administratorOnly(WorkspacePermission permission){if(!administrator(permission))throw fail(403,"Seuls le propriétaire et les administrateurs de l’espace peuvent gérer les affectations.");}
 private java.time.Instant membershipGeneration(WorkspacePermission permission){if(permission.joinedAt()==null)throw fail(503,"La vérification des accès est momentanément indisponible.");return permission.joinedAt();}
 private void read(Project project,WorkspacePermission permission,Jwt actor){if(!administrator(permission)&&!memberships.existsByProjectIdAndUserIdAndWorkspaceJoinedAt(project.getId(),UUID.fromString(actor.getSubject()),membershipGeneration(permission)))throw fail(403,"Vous n’êtes pas affecté à ce projet.");}
 private void editableAssignments(Project project){if(project.getStatus()==ProjectStatus.ARCHIVED)throw fail(409,"Restaurez ce projet pour modifier ses affectations.");}
 private Project find(UUID workspaceId,UUID projectId){return projects.findByIdAndWorkspaceId(projectId,workspaceId).orElseThrow(()->fail(404,"Projet introuvable dans cet espace."));}
 private void version(Project project,Long version){if(version==null||!version.equals(project.getVersion()))throw fail(409,"Ce projet a été modifié. Actualisez ses informations avant de réessayer.");}
 private void manage(WorkspacePermission permission){
  if(!Set.of("OWNER","ADMIN").contains(permission.role()))throw fail(403,"Seuls le propriétaire et les administrateurs peuvent gérer les projets.");
  if(permission.archived())throw fail(409,"Restaurez l’espace avant de gérer ses projets.");
  if(!permission.canManageProjects())throw fail(403,"Vous ne pouvez pas gérer les projets de cet espace.");
 }
 private String creator(Jwt jwt){
  Map<String,Object> metadata=jwt.getClaimAsMap("user_metadata");Object name=metadata==null?null:metadata.getOrDefault("full_name",metadata.get("name"));
  String value=name instanceof String text&&!text.isBlank()?text.strip():"Membre MeshX";return value.substring(0,Math.min(value.length(),100));
 }
 private ProjectResponse response(Project project,WorkspacePermission permission){return new ProjectResponse(project.getId(),project.getWorkspaceId(),project.getName(),project.getDescription(),project.getStatus(),project.getCreatedBy(),project.getCreatorName(),project.getCreatedAt(),project.getUpdatedAt(),project.getVersion(),permission.canManageProjects(),false,project.getProgress());}
 private static ProjectException fail(int status,String message){return new ProjectException(status,message);}
}
