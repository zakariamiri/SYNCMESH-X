package org.sid.meeting_service.provider;

/**
 * @author pc
 **/
public record MeetingRecordingResult(String recordingId,
                                     String downloadUrl,
                                     String fileType,
                                     String status) {
}
