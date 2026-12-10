package org.sid.workspace_service.dto;
import jakarta.validation.constraints.Size;
/** Public avatar only. The profile identifier always comes from the verified JWT. */
public record ProfilePhotoRequest(@Size(max=2048) String avatarUrl) {}
