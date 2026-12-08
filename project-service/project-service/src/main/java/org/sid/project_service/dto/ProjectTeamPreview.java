package org.sid.project_service.dto;
import java.util.List;
public record ProjectTeamPreview(int totalMembers,List<ProjectParticipantPreview> members) {}
