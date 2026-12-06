package org.sid.meeting_service.repository;

import org.sid.meeting_service.entities.MeetingParticipant;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface MeetingParticipantRepository extends JpaRepository<MeetingParticipant, UUID> {
    List<MeetingParticipant> findAllByMeetingId_IdOrderByDisplayNameAsc(UUID meetingId);
    Optional<MeetingParticipant> findByMeetingId_IdAndEmailIgnoreCase(UUID meetingId, String email);
    Optional<MeetingParticipant> findByIdAndMeetingId_Id(UUID id, UUID meetingId);
}
