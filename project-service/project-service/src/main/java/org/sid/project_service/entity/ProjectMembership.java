package org.sid.project_service.entity;
import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;
import lombok.Getter;
@Entity @Getter
@Table(name="project_memberships",schema="project",uniqueConstraints=@UniqueConstraint(columnNames={"project_id","user_id"}))
public class ProjectMembership {
 @Id private UUID id;
 @Column(nullable=false,updatable=false) private UUID projectId;
 @Column(nullable=false,updatable=false) private UUID userId;
 @Column(nullable=false) private Instant workspaceJoinedAt;
 @Column(nullable=false) private UUID assignedBy;
 @Column(nullable=false) private Instant assignedAt;
 protected ProjectMembership() {}
 public ProjectMembership(UUID projectId,UUID userId,Instant workspaceJoinedAt,UUID assignedBy){this.id=UUID.randomUUID();this.projectId=projectId;this.userId=userId;assign(workspaceJoinedAt,assignedBy);}
 public void assign(Instant joinedAt,UUID actor){this.workspaceJoinedAt=joinedAt;this.assignedBy=actor;this.assignedAt=Instant.now();}
}
