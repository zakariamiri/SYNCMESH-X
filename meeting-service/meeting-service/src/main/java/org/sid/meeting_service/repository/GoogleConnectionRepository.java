package org.sid.meeting_service.repository;

import org.sid.meeting_service.entities.GoogleConnection;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.UUID;

public interface GoogleConnectionRepository extends JpaRepository<GoogleConnection, UUID> {}
