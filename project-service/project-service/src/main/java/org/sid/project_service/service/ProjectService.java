package org.sid.project_service.service;
import java.util.UUID;
import org.sid.project_service.dto.*;
import org.sid.project_service.entity.ProjectStatus;
import org.springframework.security.oauth2.jwt.Jwt;
public interface ProjectService {
 ProjectPage list(UUID workspaceId,Jwt actor,String search,ProjectStatus status,int page,int size,String sort);
 ProjectResponse create(UUID workspaceId,Jwt actor,CreateProjectRequest request);
 ProjectResponse get(UUID workspaceId,UUID projectId,Jwt actor);
 ProjectResponse getForAccessCheck(UUID projectId,Jwt actor);
 ProjectResponse update(UUID workspaceId,UUID projectId,Jwt actor,UpdateProjectRequest request);
 ProjectResponse archive(UUID workspaceId,UUID projectId,Jwt actor,ProjectVersionRequest request,boolean archived);
 ProjectTeamResponse members(UUID workspaceId,UUID projectId,Jwt actor);
 ProjectTeamResponse assign(UUID workspaceId,UUID projectId,Jwt actor,AssignProjectMemberRequest request);
 ProjectTeamResponse removeMember(UUID workspaceId,UUID projectId,UUID userId,Jwt actor,ProjectVersionRequest request);
 void delete(UUID workspaceId,UUID projectId,Jwt actor);
}
