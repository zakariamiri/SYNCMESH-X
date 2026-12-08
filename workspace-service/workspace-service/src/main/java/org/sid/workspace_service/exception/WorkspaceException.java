package org.sid.workspace_service.exception;

public class WorkspaceException extends RuntimeException {
    private final int status;
    public WorkspaceException(int status, String detail) { super(detail); this.status = status; }
    public int status() { return status; }
}
