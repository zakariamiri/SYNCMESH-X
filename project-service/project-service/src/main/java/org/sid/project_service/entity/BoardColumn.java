package org.sid.project_service.entity;
import jakarta.persistence.*;
import java.util.UUID;
import lombok.*;
@Entity @Table(name="board_columns",schema="project") @Getter @Setter @NoArgsConstructor
public class BoardColumn {
 @Id private UUID id;
 @Column(nullable=false,updatable=false) private UUID boardId;
 @Column(nullable=false,length=80) private String name;
 @Column(nullable=false,length=7) private String color;
 @Column(nullable=false) private int position;
 @Column(nullable=false) private boolean completed;
 public BoardColumn(UUID boardId,String name,String color,int position,boolean completed){
 this.id=UUID.randomUUID();this.boardId=boardId;this.name=name;this.color=color;this.position=position;this.completed=completed;}
}
