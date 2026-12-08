package org.sid.project_service.dto;
import java.util.*;
public record ProjectPage(List<ProjectResponse> content,int number,int size,long totalElements,int totalPages,boolean canManage,boolean workspaceArchived,Map<UUID,ProjectTeamPreview> teams) {}
