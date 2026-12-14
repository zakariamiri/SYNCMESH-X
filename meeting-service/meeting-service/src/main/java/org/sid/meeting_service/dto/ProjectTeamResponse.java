package org.sid.meeting_service.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

import java.util.List;
import java.util.UUID;

@JsonIgnoreProperties(ignoreUnknown = true)
public record ProjectTeamResponse(List<Person> people) {
    @JsonIgnoreProperties(ignoreUnknown = true)
    public record Person(UUID userId, String displayName, String email, boolean assigned, boolean automaticAccess) {}
}
