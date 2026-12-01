package org.sid.meeting_service.entities;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.OffsetDateTime;

@Entity
@Table(name = "google_oauth_state")
public class GoogleOAuthState {
    @Id
    @Column(name = "state", length = 80)
    private String state;
    @Column(name = "user_id", nullable = false)
    private java.util.UUID userId;
    @Column(name = "expires_at", nullable = false)
    private OffsetDateTime expiresAt;

    protected GoogleOAuthState() {}
    public GoogleOAuthState(String state, java.util.UUID userId, OffsetDateTime expiresAt) {
        this.state = state;
        this.userId = userId;
        this.expiresAt = expiresAt;
    }
    public String getState() { return state; }
    public java.util.UUID getUserId() { return userId; }
    public OffsetDateTime getExpiresAt() { return expiresAt; }
}
