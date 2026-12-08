package org.sid.workspace_service.dto;

import java.util.UUID;

/** Identity extracted from the verified principal at the HTTP boundary. */
public record AuthenticatedUser(UUID id, String email, String displayName, String avatarUrl) {
 public AuthenticatedUser(UUID id,String email,String displayName){this(id,email,displayName,null);}
}
