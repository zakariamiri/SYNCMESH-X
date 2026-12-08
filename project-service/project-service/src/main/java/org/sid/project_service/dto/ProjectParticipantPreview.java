package org.sid.project_service.dto;
import java.util.UUID;
public record ProjectParticipantPreview(UUID userId,String displayName,String avatarUrl) {}
