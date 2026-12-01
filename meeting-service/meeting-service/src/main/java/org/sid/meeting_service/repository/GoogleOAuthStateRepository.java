package org.sid.meeting_service.repository;

import org.sid.meeting_service.entities.GoogleOAuthState;
import org.springframework.data.jpa.repository.JpaRepository;
import java.time.OffsetDateTime;

public interface GoogleOAuthStateRepository extends JpaRepository<GoogleOAuthState, String> {
    long deleteByExpiresAtBefore(OffsetDateTime time);
}
