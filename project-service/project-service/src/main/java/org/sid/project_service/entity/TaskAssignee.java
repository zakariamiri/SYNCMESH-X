package org.sid.project_service.entity;
import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;
import lombok.*;
@Entity @Table(name="task_assignees",schema="project",uniqueConstraints=@UniqueConstraint(columnNames={"task_id","user_id"})) @Getter @Setter @NoArgsConstructor
public class TaskAssignee {
 @Id private UUID id;
 @Column(nullable=false,updatable=false) private UUID taskId;
 @Column(nullable=false,updatable=false) private UUID userId;
 @Column(nullable=false) private Instant workspaceJoinedAt;
 @Column(nullable=false) private Instant assignedAt;
 @Column(nullable=false) private UUID assignedBy;
 public TaskAssignee(UUID taskId,UUID userId,Instant joinedAt,UUID actor){
 this.id=UUID.randomUUID();this.taskId=taskId;this.userId=userId;this.workspaceJoinedAt=joinedAt;this.assignedBy=actor;this.assignedAt=Instant.now();}
}
