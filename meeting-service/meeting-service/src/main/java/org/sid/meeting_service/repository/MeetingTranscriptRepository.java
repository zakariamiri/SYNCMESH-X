package org.sid.meeting_service.repository;

import org.sid.meeting_service.entities.MeetingTranscript;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;
import java.util.UUID;

public interface MeetingTranscriptRepository extends JpaRepository<MeetingTranscript, UUID> {
    Optional<MeetingTranscript> findByMeeting_Id(UUID meetingId);
}
