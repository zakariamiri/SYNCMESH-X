package org.sid.meeting_service.entities;

import jakarta.persistence.*;
import java.util.UUID;

/**
 * @author pc
 **/
@Entity
@Table(name = "meeting_participants")
public class MeetingParticipant {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    private String email;

    private String displayName;

    private String providerUserId;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "meeting_id", referencedColumnName = "id", nullable = false)
    private Meeting meetingId;

    protected MeetingParticipant() {}

    public MeetingParticipant(String email, String displayName, Meeting meetingId) {
        this.email = email;
        this.displayName = displayName;
        this.meetingId = meetingId;
    }

    public UUID getId() { return id; }
    public String getEmail() { return email; }
    public String getDisplayName() { return displayName; }
    public String getProviderUserId() { return providerUserId; }
    public Meeting getMeetingId() { return meetingId; }

}
