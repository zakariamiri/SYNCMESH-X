package org.sid.meeting_service.entities;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.OffsetDateTime;
import java.util.UUID;

@Entity
@Table(name = "google_connection")
public class GoogleConnection {
    @Id
    @Column(name = "user_id")
    private UUID userId;
    @Column(name = "encrypted_refresh_token", nullable = false, columnDefinition = "text")
    private String encryptedRefreshToken;
    @Column(name = "connected_at", nullable = false)
    private OffsetDateTime connectedAt;

    protected GoogleConnection() {}
    public GoogleConnection(UUID userId, String encryptedRefreshToken, OffsetDateTime connectedAt) {
        this.userId = userId;
        this.encryptedRefreshToken = encryptedRefreshToken;
        this.connectedAt = connectedAt;
    }
    public UUID getUserId() { return userId; }
    public String getEncryptedRefreshToken() { return encryptedRefreshToken; }
    public OffsetDateTime getConnectedAt() { return connectedAt; }
}
