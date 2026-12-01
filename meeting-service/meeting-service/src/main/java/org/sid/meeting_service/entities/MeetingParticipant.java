//package org.sid.meeting_service.entities;
//
//import jakarta.persistence.*;
//import org.sid.meeting_service.enums.InvitationStatus;
//
//import java.util.UUID;
//
///**
// * @author pc
// **/
//@Entity
//@Table(name = "meeting_participants")
//public class MeetingParticipant {
//    @Id
//    @GeneratedValue(strategy = GenerationType.UUID)
//    private UUID id;
//
//    private UUID meetingId;
//
//    private String email;
//
//    private String displayName;
//
//    private String providerUserId;
//    @Enumerated(EnumType.STRING)
//    private InvitationStatus invitationStatus;
//
//}
