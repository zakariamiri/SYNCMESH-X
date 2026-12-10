package org.sid.project_service.entity;
import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;
import lombok.*;
@Entity @Table(name="kanban_outbox",schema="project") @Getter @NoArgsConstructor
public class KanbanOutbox {
 @Id private UUID id;
 @Column(nullable=false) private UUID workspaceId;
 @Column(nullable=false) private UUID projectId;
 @Column(nullable=false) private UUID taskId;
 @Column(nullable=false) private UUID recipientId;
 @Column(nullable=false,length=40) private String kind;
 @Column(nullable=false,length=200) private String taskTitle;
 @Column(nullable=false,length=500) private String resourcePath;
 @Column(nullable=false) private Instant createdAt;
 private Instant deliveredAt;
 @Column(nullable=false) private int attempts;
 public KanbanOutbox(UUID workspaceId,Task task,UUID recipientId,String kind){
 this.id=UUID.randomUUID();this.workspaceId=workspaceId;this.projectId=task.getProjectId();this.taskId=task.getId();this.recipientId=recipientId;this.kind=kind;
 this.taskTitle=task.getTitle();this.resourcePath="/workspaces/"+workspaceId+"/projects/"+projectId+"/kanban?task="+taskId;this.createdAt=Instant.now();}
 public void attempted(){attempts++;}
 public void delivered(){deliveredAt=Instant.now();}
}
