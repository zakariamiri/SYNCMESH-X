package org.sid.project_service.controller;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.net.URI;
import java.util.UUID;
import org.sid.project_service.dto.*;
import org.sid.project_service.entity.ProjectStatus;
import org.sid.project_service.service.ProjectService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
@RestController @RequestMapping("/api/workspaces/{workspaceId}/projects")
public class ProjectController {
 private final ProjectService service;
 public ProjectController(ProjectService service){this.service=service;}
 @GetMapping public ProjectPage list(@PathVariable UUID workspaceId,@AuthenticationPrincipal Jwt actor,
  @RequestParam(defaultValue="") @Size(max=120) String search,@RequestParam(defaultValue="ACTIVE") ProjectStatus status,
  @RequestParam(defaultValue="0") @Min(0) int page,@RequestParam(defaultValue="12") @Min(1) @Max(100) int size,
  @RequestParam(defaultValue="updatedAt,desc") String sort){return service.list(workspaceId,actor,search,status,page,size,sort);}
 @PostMapping public ResponseEntity<ProjectResponse> create(@PathVariable UUID workspaceId,@AuthenticationPrincipal Jwt actor,@Valid @RequestBody CreateProjectRequest request){var result=service.create(workspaceId,actor,request);return ResponseEntity.created(URI.create("/api/workspaces/"+workspaceId+"/projects/"+result.id())).body(result);}
 @GetMapping("/{projectId}") public ProjectResponse get(@PathVariable UUID workspaceId,@PathVariable UUID projectId,@AuthenticationPrincipal Jwt actor){return service.get(workspaceId,projectId,actor);}
 @PatchMapping("/{projectId}") public ProjectResponse update(@PathVariable UUID workspaceId,@PathVariable UUID projectId,@AuthenticationPrincipal Jwt actor,@Valid @RequestBody UpdateProjectRequest request){return service.update(workspaceId,projectId,actor,request);}
 @PatchMapping("/{projectId}/archive") public ProjectResponse archive(@PathVariable UUID workspaceId,@PathVariable UUID projectId,@AuthenticationPrincipal Jwt actor,@Valid @RequestBody ProjectVersionRequest request){return service.archive(workspaceId,projectId,actor,request,true);}
 @PatchMapping("/{projectId}/restore") public ProjectResponse restore(@PathVariable UUID workspaceId,@PathVariable UUID projectId,@AuthenticationPrincipal Jwt actor,@Valid @RequestBody ProjectVersionRequest request){return service.archive(workspaceId,projectId,actor,request,false);}
 @GetMapping("/{projectId}/members") public ProjectTeamResponse members(@PathVariable UUID workspaceId,@PathVariable UUID projectId,@AuthenticationPrincipal Jwt actor){return service.members(workspaceId,projectId,actor);}
 @PostMapping("/{projectId}/members") public ProjectTeamResponse assign(@PathVariable UUID workspaceId,@PathVariable UUID projectId,@AuthenticationPrincipal Jwt actor,@Valid @RequestBody AssignProjectMemberRequest request){return service.assign(workspaceId,projectId,actor,request);}
 @DeleteMapping("/{projectId}/members/{userId}") public ProjectTeamResponse removeMember(@PathVariable UUID workspaceId,@PathVariable UUID projectId,@PathVariable UUID userId,@AuthenticationPrincipal Jwt actor,@Valid @RequestBody ProjectVersionRequest request){return service.removeMember(workspaceId,projectId,userId,actor,request);}
 @DeleteMapping("/{projectId}") public void delete(@PathVariable UUID workspaceId,@PathVariable UUID projectId,@AuthenticationPrincipal Jwt actor){service.delete(workspaceId,projectId,actor);}
}
