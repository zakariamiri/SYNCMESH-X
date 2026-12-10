package org.sid.project_service.entity;
import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;
import lombok.*;
@Entity @Table(name="task_comments",schema="project") @Getter @Setter @NoArgsConstructor
public class TaskComment {
 @Id private UUID id;
 @Column(nullable=false,updatable=false) private UUID taskId;
 @Column(nullable=false,updatable=false) private UUID authorId;
 @Column(nullable=false,length=100) private String authorName;
 @Column(nullable=false,length=4000) private String content;
 @Column(nullable=false,updatable=false) private Instant createdAt;
 @Column(nullable=false) private Instant updatedAt;
 @Version private Long version;
 public TaskComment(UUID taskId,UUID actor,String name,String content){
 this.id=UUID.randomUUID();this.taskId=taskId;this.authorId=actor;this.authorName=name;this.content=content;this.createdAt=Instant.now();this.updatedAt=createdAt;}
 public void revise(String content){this.content=content;this.updatedAt=Instant.now();}
}
