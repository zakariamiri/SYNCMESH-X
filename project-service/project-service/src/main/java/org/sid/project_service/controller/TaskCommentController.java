package org.sid.project_service.controller;
import jakarta.validation.Valid;
import java.util.UUID;
import org.sid.project_service.dto.KanbanDto.*;
import org.sid.project_service.service.KanbanService;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController @RequestMapping("/api/workspaces/{workspaceId}/projects/{projectId}/kanban/tasks/{taskId}/comments")
public class TaskCommentController {
 private final KanbanService service;public TaskCommentController(KanbanService service){this.service=service;}
 @GetMapping public Slice<CommentView> get(@PathVariable UUID workspaceId,@PathVariable UUID projectId,@PathVariable UUID taskId,@AuthenticationPrincipal Jwt actor,@RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="30") int size){return service.comments(workspaceId,projectId,taskId,actor,page,size);}
 @PostMapping @ResponseStatus(org.springframework.http.HttpStatus.CREATED)
 public BoardView create(@PathVariable UUID workspaceId,@PathVariable UUID projectId,@PathVariable UUID taskId,@AuthenticationPrincipal Jwt actor,@Valid @RequestBody CommentInput input){return service.addComment(workspaceId,projectId,taskId,actor,input);}
 @PatchMapping("/{commentId}") public BoardView update(@PathVariable UUID workspaceId,@PathVariable UUID projectId,@PathVariable UUID taskId,@PathVariable UUID commentId,@AuthenticationPrincipal Jwt actor,@Valid @RequestBody CommentInput input){return service.changeComment(workspaceId,projectId,taskId,commentId,actor,input,false);}
 @DeleteMapping("/{commentId}") public BoardView delete(@PathVariable UUID workspaceId,@PathVariable UUID projectId,@PathVariable UUID taskId,@PathVariable UUID commentId,@AuthenticationPrincipal Jwt actor,@Valid @RequestBody CommentInput input){return service.changeComment(workspaceId,projectId,taskId,commentId,actor,input,true);}
}
