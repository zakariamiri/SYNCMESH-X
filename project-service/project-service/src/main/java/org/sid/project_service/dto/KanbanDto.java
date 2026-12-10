package org.sid.project_service.dto;
import jakarta.validation.*;
import jakarta.validation.constraints.*;
import java.time.*;
import java.util.*;
import org.sid.project_service.entity.TaskPriority;
public final class KanbanDto {
 private KanbanDto(){}
 public record Revision(@NotNull @PositiveOrZero Long boardVersion,@NotNull @PositiveOrZero Long version){}
 public record BoardChange(@NotNull @PositiveOrZero Long boardVersion,@NotBlank @Size(max=120) String name){}
 public record ColumnInput(@NotNull @PositiveOrZero Long boardVersion,@NotBlank @Size(max=80) String name,
  @NotNull @Pattern(regexp="#[0-9a-fA-F]{6}") String color,@NotNull Boolean completed){}
 public record ColumnOrder(@NotNull @PositiveOrZero Long boardVersion,@NotEmpty @Size(max=30) List<@NotNull UUID> columnIds){}
 public record ColumnRemoval(@NotNull @PositiveOrZero Long boardVersion,UUID targetColumnId){}
 public record TaskInput(@NotNull @PositiveOrZero Long boardVersion,@PositiveOrZero Long version,
  @NotBlank @Size(max=200) String title,@Size(max=10000) String description,@NotNull UUID columnId,
  @NotNull TaskPriority priority,LocalDate dueDate,@Size(max=50) List<@NotNull UUID> assigneeIds,
  @Size(max=8) List<@NotBlank @Size(max=32) String> labels){}
 public record Move(@NotNull @PositiveOrZero Long boardVersion,@NotNull @PositiveOrZero Long version,
  @NotNull UUID columnId,@Min(0) int position){}
 public record Assign(@NotNull @PositiveOrZero Long boardVersion,@NotNull @PositiveOrZero Long version,
  @NotNull @Size(max=50) List<@NotNull UUID> userIds){}
 public record CommentInput(@NotNull @PositiveOrZero Long boardVersion,@PositiveOrZero Long version,@NotBlank @Size(max=4000) String content){}
 public record Person(UUID userId,String displayName,String email,String avatarUrl,String role){}
 public record ColumnView(UUID id,String name,String color,int position,boolean completed){}
 public record TaskView(UUID id,UUID projectId,UUID columnId,String title,String description,TaskPriority priority,
  int position,LocalDate dueDate,boolean archived,UUID createdBy,Instant createdAt,Instant updatedAt,Long version,
  List<UUID> assigneeIds,List<String> labels,long commentCount,boolean canEdit,boolean canDelete){}
 public record BoardView(UUID id,UUID workspaceId,UUID projectId,String name,Long version,
  List<ColumnView> columns,List<TaskView> tasks,List<Person> people,boolean canCreate,boolean canManage,boolean canAssign){}
 public record CommentView(UUID id,UUID authorId,String authorName,String content,Instant createdAt,Instant updatedAt,Long version,boolean canEdit){}
 public record ActivityView(UUID id,UUID actorId,String actorName,String kind,String description,Instant createdAt){}
 public record Slice<T>(List<T> content,int number,int size,long totalElements,int totalPages){}
 public record TaskDetail(TaskView task,Slice<CommentView> comments,Slice<ActivityView> activities){}
}
