package org.sid.document_service.access;

import java.util.UUID;

public interface WorkspaceAccessChecker {
    // For a non-null project, also verify that it belongs to this workspace and is accessible.
    boolean allows(UUID userId, UUID workspaceId, UUID projectId, Action action);

    enum Action { CREATE, READ, EDIT, MOVE, ARCHIVE }
}
