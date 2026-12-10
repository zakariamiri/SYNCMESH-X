package org.sid.project_service.controller;
import jakarta.validation.Valid;
import java.util.UUID;
import org.sid.project_service.dto.KanbanDto.*;
import org.sid.project_service.service.KanbanService;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController @RequestMapping("/api/workspaces/{workspaceId}/projects/{projectId}/kanban")
public class BoardController {
 private final KanbanService service;public BoardController(KanbanService service){this.service=service;}
 @GetMapping public BoardView get(@PathVariable UUID workspaceId,@PathVariable UUID projectId,@AuthenticationPrincipal Jwt actor){return service.board(workspaceId,projectId,actor);}
 @PostMapping public BoardView initialize(@PathVariable UUID workspaceId,@PathVariable UUID projectId,@AuthenticationPrincipal Jwt actor){return service.board(workspaceId,projectId,actor);}
 @PatchMapping public BoardView rename(@PathVariable UUID workspaceId,@PathVariable UUID projectId,@AuthenticationPrincipal Jwt actor,@Valid @RequestBody BoardChange input){return service.renameBoard(workspaceId,projectId,actor,input);}
 @PostMapping("/columns") @ResponseStatus(org.springframework.http.HttpStatus.CREATED)
 public BoardView add(@PathVariable UUID workspaceId,@PathVariable UUID projectId,@AuthenticationPrincipal Jwt actor,@Valid @RequestBody ColumnInput input){return service.addColumn(workspaceId,projectId,actor,input);}
 @PatchMapping("/columns/{columnId}") public BoardView update(@PathVariable UUID workspaceId,@PathVariable UUID projectId,@PathVariable UUID columnId,@AuthenticationPrincipal Jwt actor,@Valid @RequestBody ColumnInput input){return service.updateColumn(workspaceId,projectId,columnId,actor,input);}
 @PatchMapping("/columns/reorder") public BoardView reorder(@PathVariable UUID workspaceId,@PathVariable UUID projectId,@AuthenticationPrincipal Jwt actor,@Valid @RequestBody ColumnOrder input){return service.reorderColumns(workspaceId,projectId,actor,input);}
 @DeleteMapping("/columns/{columnId}") public BoardView remove(@PathVariable UUID workspaceId,@PathVariable UUID projectId,@PathVariable UUID columnId,@AuthenticationPrincipal Jwt actor,@Valid @RequestBody ColumnRemoval input){return service.deleteColumn(workspaceId,projectId,columnId,actor,input);}
}
