package org.sid.project_service.entity;
import jakarta.persistence.*;
import java.util.UUID;
import lombok.*;
/** Logical references only; resource authorization remains with its owning service. */
@Entity @Table(name="task_resources",schema="project") @Getter @NoArgsConstructor
public class TaskResource {
 @Id private UUID id;
 @Column(nullable=false) private UUID taskId;
 @Column(nullable=false) private UUID resourceId;
 @Column(nullable=false,length=16) private String resourceType;
}
