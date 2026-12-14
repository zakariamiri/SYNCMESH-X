package org.sid.document_service.access;

import java.util.UUID;
import java.util.List;

public interface WorkspaceAccessChecker {
    // For a non-null project, also verify that it belongs to this workspace and is accessible.
    boolean allows(UUID userId, UUID workspaceId, UUID projectId, Action action);

    default List<Member> activeMembers(UUID workspaceId) {
        throw new UnsupportedOperationException("Workspace directory unavailable");
    }

    record Member(UUID userId, String displayName, String role, String status) {}
    enum Action { CREATE, READ, EDIT, MOVE, ARCHIVE, SHARE }
}
