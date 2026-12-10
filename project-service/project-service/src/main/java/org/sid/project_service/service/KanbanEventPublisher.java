package org.sid.project_service.service;
import org.sid.project_service.entity.KanbanOutbox;
/** Adapter contract: publish persistently using event.id as the deduplication key, return after broker confirmation. */
public interface KanbanEventPublisher { void publish(KanbanOutbox event); }
