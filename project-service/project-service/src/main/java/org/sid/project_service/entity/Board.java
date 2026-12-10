package org.sid.project_service.entity;
import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;
import lombok.*;
@Entity @Table(name="boards",schema="project") @Getter @Setter @NoArgsConstructor
public class Board {
 @Id private UUID id;
 @Column(nullable=false,unique=true,updatable=false) private UUID projectId;
 @Column(nullable=false,length=120) private String name;
 @Column(nullable=false) private Instant updatedAt;
 @Version private Long version;
 public Board(UUID projectId){this.id=UUID.randomUUID();this.projectId=projectId;this.name="Tableau Kanban";touch();}
 public void touch(){updatedAt=Instant.now();}
}
