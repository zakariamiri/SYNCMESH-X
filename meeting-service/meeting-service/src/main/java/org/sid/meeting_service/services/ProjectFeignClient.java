package org.sid.meeting_service.services;

import org.sid.meeting_service.dto.ProjectTeamResponse;
import org.sid.meeting_service.dto.ProjectAccessResponse;
import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestHeader;

import java.util.List;
import java.util.UUID;

/**
 * @author pc
 **/
@FeignClient(name = "project-service", url = "${project-service.url}")
public interface ProjectFeignClient {
    @GetMapping("/api/workspaces/{workspaceId}/projects/{projectId}/members")
    ProjectTeamResponse getMembers(@PathVariable("workspaceId") UUID workspaceId,
                                   @PathVariable("projectId") UUID projectId,
                                   @RequestHeader("Authorization") String authorization);

    @GetMapping("/api/projects/{projectId}/access")
    ProjectAccessResponse checkProjectAccess(@PathVariable("projectId") UUID projectId,
                                             @RequestHeader("Authorization") String authorization);
}
