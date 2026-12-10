package org.sid.project_service.controller;
import jakarta.validation.Valid;
import java.util.UUID;
import org.sid.project_service.dto.KanbanDto.*;
import org.sid.project_service.service.KanbanService;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import org.sid.project_service.entity.TaskPriority;
@RestController @RequestMapping("/api/workspaces/{workspaceId}/projects/{projectId}/kanban/tasks")
public class TaskController {
 private final KanbanService service;public TaskController(KanbanService service){this.service=service;}
 @GetMapping public Slice<TaskView> list(@PathVariable UUID workspaceId,@PathVariable UUID projectId,@AuthenticationPrincipal Jwt actor,
  @RequestParam(defaultValue="") String search,@RequestParam(required=false) TaskPriority priority,@RequestParam(required=false) UUID assignee,
  @RequestParam(defaultValue="ALL") String due,@RequestParam(defaultValue="false") boolean archived,@RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="30") int size){return service.list(workspaceId,projectId,actor,search,priority,assignee,due,archived,page,size);}
 @PostMapping @ResponseStatus(org.springframework.http.HttpStatus.CREATED)
 public BoardView create(@PathVariable UUID workspaceId,@PathVariable UUID projectId,@AuthenticationPrincipal Jwt actor,@Valid @RequestBody TaskInput input){return service.createTask(workspaceId,projectId,actor,input);}
 @GetMapping("/{taskId}") public TaskDetail get(@PathVariable UUID workspaceId,@PathVariable UUID projectId,@PathVariable UUID taskId,@AuthenticationPrincipal Jwt actor){return service.detail(workspaceId,projectId,taskId,actor);}
 @PatchMapping("/{taskId}") public BoardView update(@PathVariable UUID workspaceId,@PathVariable UUID projectId,@PathVariable UUID taskId,@AuthenticationPrincipal Jwt actor,@Valid @RequestBody TaskInput input){return service.updateTask(workspaceId,projectId,taskId,actor,input);}
 @PatchMapping("/{taskId}/move") public BoardView move(@PathVariable UUID workspaceId,@PathVariable UUID projectId,@PathVariable UUID taskId,@AuthenticationPrincipal Jwt actor,@Valid @RequestBody Move input){return service.move(workspaceId,projectId,taskId,actor,input);}
 @PatchMapping("/{taskId}/assignees") public BoardView assign(@PathVariable UUID workspaceId,@PathVariable UUID projectId,@PathVariable UUID taskId,@AuthenticationPrincipal Jwt actor,@Valid @RequestBody Assign input){return service.assignTask(workspaceId,projectId,taskId,actor,input);}
 @PatchMapping("/{taskId}/archive") public BoardView archive(@PathVariable UUID workspaceId,@PathVariable UUID projectId,@PathVariable UUID taskId,@AuthenticationPrincipal Jwt actor,@Valid @RequestBody Revision input){return service.archive(workspaceId,projectId,taskId,actor,input,true);}
 @PatchMapping("/{taskId}/restore") public BoardView restore(@PathVariable UUID workspaceId,@PathVariable UUID projectId,@PathVariable UUID taskId,@AuthenticationPrincipal Jwt actor,@Valid @RequestBody Revision input){return service.archive(workspaceId,projectId,taskId,actor,input,false);}
 @DeleteMapping("/{taskId}") public BoardView delete(@PathVariable UUID workspaceId,@PathVariable UUID projectId,@PathVariable UUID taskId,@AuthenticationPrincipal Jwt actor,@Valid @RequestBody Revision input,@RequestParam String confirmation){return service.deleteTask(workspaceId,projectId,taskId,actor,input,confirmation);}
 @GetMapping("/{taskId}/activities") public Slice<ActivityView> activity(@PathVariable UUID workspaceId,@PathVariable UUID projectId,@PathVariable UUID taskId,@AuthenticationPrincipal Jwt actor,@RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="30") int size){return service.activities(workspaceId,projectId,taskId,actor,page,size);}
}
