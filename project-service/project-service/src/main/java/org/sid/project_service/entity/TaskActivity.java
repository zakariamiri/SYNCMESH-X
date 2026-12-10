package org.sid.project_service.entity;
import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;
import lombok.*;
@Entity @Table(name="task_activities",schema="project") @Getter @NoArgsConstructor
public class TaskActivity {
 @Id private UUID id;
 @Column(nullable=false,updatable=false) private UUID taskId;
 @Column(nullable=false,updatable=false) private UUID actorId;
 @Column(nullable=false,length=100,updatable=false) private String actorName;
 @Column(nullable=false,length=40,updatable=false) private String kind;
 @Column(nullable=false,length=1000,updatable=false) private String description;
 @Column(nullable=false,updatable=false) private Instant createdAt;
 public TaskActivity(UUID taskId,UUID actor,String name,String kind,String description){
 this.id=UUID.randomUUID();this.taskId=taskId;this.actorId=actor;this.actorName=name;this.kind=kind;this.description=description;this.createdAt=Instant.now();}
}
