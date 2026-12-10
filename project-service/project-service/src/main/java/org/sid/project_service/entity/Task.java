package org.sid.project_service.entity;
import jakarta.persistence.*;
import java.time.*;
import java.util.*;
import lombok.*;
@Entity @Table(name="tasks",schema="project") @Getter @Setter @NoArgsConstructor
public class Task {
 @Id private UUID id;
 @Column(nullable=false,updatable=false) private UUID projectId;
 @Column(nullable=false,updatable=false) private UUID boardId;
 @Column(nullable=false) private UUID columnId;
 @Column(nullable=false,length=200) private String title;
 @Column(nullable=false,length=10000) private String description;
 @Enumerated(EnumType.STRING) @Column(nullable=false,length=10) private TaskPriority priority;
 @Column(nullable=false) private int position;
 private LocalDate dueDate;
 @Column(nullable=false) private boolean archived;
 @Column(nullable=false,updatable=false) private UUID createdBy;
 @Column(nullable=false,updatable=false) private Instant createdAt;
 @Column(nullable=false) private Instant updatedAt;
 @Version private Long version;
 @ElementCollection @org.hibernate.annotations.BatchSize(size=100) @CollectionTable(name="task_labels",schema="project",joinColumns=@JoinColumn(name="task_id"))
 @Column(name="name",length=32,nullable=false) private Set<String> labels=new LinkedHashSet<>();
 public Task(UUID projectId,UUID boardId,UUID columnId,UUID actor){
  this.id=UUID.randomUUID();this.projectId=projectId;this.boardId=boardId;this.columnId=columnId;this.createdBy=actor;
  this.createdAt=Instant.now();touch();this.description="";this.priority=TaskPriority.MEDIUM;
 }
 public void touch(){updatedAt=Instant.now();}
}
