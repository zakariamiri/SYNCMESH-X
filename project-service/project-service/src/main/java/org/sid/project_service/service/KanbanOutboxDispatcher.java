package org.sid.project_service.service;
import org.sid.project_service.repository.KanbanOutboxRepository;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.slf4j.*;
/** Explicit dispatch entry point for a future scheduled/broker adapter. No publisher means events remain pending. */
@Service
public class KanbanOutboxDispatcher {
 private static final Logger log=LoggerFactory.getLogger(KanbanOutboxDispatcher.class);
 private final KanbanOutboxRepository events;private final ObjectProvider<KanbanEventPublisher> publisher;
 public KanbanOutboxDispatcher(KanbanOutboxRepository events,ObjectProvider<KanbanEventPublisher> publisher){this.events=events;this.publisher=publisher;}
 @Transactional public int dispatchPending(){
  var adapter=publisher.getIfAvailable();if(adapter==null)return 0;int sent=0;
  for(var event:events.findTop50ByDeliveredAtIsNullOrderByCreatedAtAsc()){
   event.attempted();try{adapter.publish(event);event.delivered();sent++;}catch(RuntimeException error){log.warn("Kanban event pending id={} ({})",event.getId(),error.getClass().getSimpleName());}
  }return sent;
 }
}
