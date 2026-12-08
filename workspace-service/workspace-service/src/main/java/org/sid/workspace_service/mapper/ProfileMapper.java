package org.sid.workspace_service.mapper;

import org.sid.workspace_service.dto.ProfileResponse;
import org.sid.workspace_service.entity.WorkspaceProfile;

public final class ProfileMapper {
    private ProfileMapper() {}

    public static ProfileResponse toResponse(WorkspaceProfile profile) {
        return new ProfileResponse(
                profile.getId(),
                profile.getEmail(),
                profile.getDisplayName(),
                profile.getCreatedAt(),
                profile.getUpdatedAt(),profile.getAvatarUrl());
    }
}
