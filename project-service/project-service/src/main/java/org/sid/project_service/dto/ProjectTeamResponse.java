package org.sid.project_service.dto;
import java.util.List;
public record ProjectTeamResponse(ProjectResponse project,List<ProjectMemberResponse> people) {}
