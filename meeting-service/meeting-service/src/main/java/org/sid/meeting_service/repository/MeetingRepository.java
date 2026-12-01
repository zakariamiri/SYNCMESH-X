package org.sid.meeting_service.repository;

import org.sid.meeting_service.entities.Meeting;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.UUID;
import java.util.Optional;
import java.util.List;

/**
 * @author pc
 **/
public interface MeetingRepository extends JpaRepository<Meeting, UUID> {
    Optional<Meeting> findByIdAndCreatedBy(UUID id, UUID createdBy);
    List<Meeting> findAllByCreatedByOrderByCreatedAtDesc(UUID createdBy);

}
