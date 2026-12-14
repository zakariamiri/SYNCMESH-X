package org.sid.meeting_service.repository;

import org.sid.meeting_service.entities.Meeting;
import org.sid.meeting_service.dto.MeetingListResponse;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;
import java.util.Optional;
import java.util.List;

/**
 * @author pc
 **/
public interface MeetingRepository extends JpaRepository<Meeting, UUID> {
    Optional<Meeting> findByIdAndCreatedBy(UUID id, UUID createdBy);
    Optional<Meeting> findByCreatedByAndCreationRequestId(UUID createdBy, UUID creationRequestId);
    List<Meeting> findAllByCreatedByOrderByCreatedAtDesc(UUID createdBy);
    List<Meeting> findAllByOrderByCreatedAtDesc();
    @Query("select new org.sid.meeting_service.dto.MeetingListResponse(m.id, m.projectId, m.createdBy, m.title, " +
            "m.provider, m.providerMeetingId, m.joinUrl, m.status, m.linkStatus, m.startsAt, m.endsAt, m.createdAt) " +
            "from Meeting m order by m.createdAt desc")
    List<MeetingListResponse> findAllListItemsByCreatedAtDesc();
    @Modifying
    @Transactional
    @Query(value = "UPDATE meeting.meeting SET status = CASE " +
            "WHEN ends_at IS NOT NULL AND ends_at <= CURRENT_TIMESTAMP THEN 'COMPLETED' " +
            "WHEN starts_at IS NOT NULL AND starts_at <= CURRENT_TIMESTAMP THEN 'IN_PROGRESS' " +
            "ELSE 'SCHEDULED' END WHERE status IN ('SCHEDULED', 'IN_PROGRESS')", nativeQuery = true)
    int refreshLifecycleStatuses();

    @Modifying
    @Transactional
    @Query(value = "UPDATE meeting.meeting SET link_status = 'FAILED', link_updated_at = CURRENT_TIMESTAMP " +
            "WHERE (link_status = 'PROVISIONING' AND link_updated_at <= CURRENT_TIMESTAMP - INTERVAL '2 minutes') " +
            "OR (link_status = 'PENDING' AND link_updated_at <= CURRENT_TIMESTAMP - INTERVAL '10 minutes')", nativeQuery = true)
    int failStaleMeetingLinks();

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Transactional
    @Query("update Meeting m set m.linkStatus = 'PROVISIONING', m.linkUpdatedAt = :now " +
            "where m.id = :meetingId and m.linkStatus = 'FAILED' and m.status not in ('CANCELLED', 'COMPLETED')")
    int claimLinkRetry(@Param("meetingId") UUID meetingId, @Param("now") java.time.OffsetDateTime now);

}
