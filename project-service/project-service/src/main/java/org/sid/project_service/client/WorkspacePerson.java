package org.sid.project_service.client;
import java.time.Instant;
import java.util.UUID;
public record WorkspacePerson(UUID userId,String displayName,String email,String role,String status,Instant joinedAt,String avatarUrl) {
 public WorkspacePerson(UUID userId,String displayName,String email,String role,String status,Instant joinedAt){this(userId,displayName,email,role,status,joinedAt,null);}
}
