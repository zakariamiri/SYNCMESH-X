package org.sid.project_service.entity;
import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;
import lombok.Getter;
@Entity @Table(name="projects", schema="project") @Getter
public class Project {
 @Id private UUID id;
 @Column(nullable=false,updatable=false) private UUID workspaceId;
 @Column(nullable=false,length=120) private String name;
 @Column(nullable=false,length=1000) private String description;
 @Enumerated(EnumType.STRING) @Column(nullable=false,length=16) private ProjectStatus status;
 @Column(nullable=false,updatable=false) private UUID createdBy;
 @Column(nullable=false,updatable=false,length=100) private String creatorName;
 @Column(nullable=false,updatable=false) private Instant createdAt;
 @Column(nullable=false) private Instant updatedAt;
 @Column private Integer progress;
 @Version private Long version;
 protected Project() {}
 public Project(UUID workspaceId,String name,String description,UUID actor,String creatorName) {
  this.id=UUID.randomUUID();this.workspaceId=workspaceId;this.name=name.strip();this.description=description==null?"":description.strip();
  this.status=ProjectStatus.ACTIVE;this.createdBy=actor;this.creatorName=creatorName;this.createdAt=Instant.now();this.updatedAt=this.createdAt;
 }
 public void revise(String name,String description) { if(name!=null)this.name=name.strip();if(description!=null)this.description=description.strip();this.updatedAt=Instant.now(); }
 public void updateProgress(Integer progress) { this.progress=progress;this.updatedAt=Instant.now(); }
 public void touch() { this.updatedAt=Instant.now(); }
 public void archive(boolean archived) {this.status=archived?ProjectStatus.ARCHIVED:ProjectStatus.ACTIVE;this.updatedAt=Instant.now();}
}
