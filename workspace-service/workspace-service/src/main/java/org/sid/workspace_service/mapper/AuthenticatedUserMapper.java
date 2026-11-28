package org.sid.workspace_service.mapper;

import java.util.Map;
import java.util.UUID;
import org.sid.workspace_service.dto.AuthenticatedUser;
import org.springframework.security.oauth2.jwt.Jwt;

/** Converts a verified security principal into application data. */
public final class AuthenticatedUserMapper {
    private AuthenticatedUserMapper() {}

    public static AuthenticatedUser from(Jwt identity) {
        String email = identity.getClaimAsString("email");
        if (email != null && email.length() > 254) {
            email = null;
        }

        Map<String, Object> metadata = identity.getClaimAsMap("user_metadata");
        Object fullName = metadata == null ? null : metadata.getOrDefault("full_name", metadata.get("name"));
        String name = fullName instanceof String value && !value.isBlank() ? value.strip() : "Membre MeshX";
        name = name.substring(0, Math.min(name.length(), 100));

        return new AuthenticatedUser(UUID.fromString(identity.getSubject()), email, name);
    }
}
