package org.sid.workspace_service.service;

import java.util.UUID;
import java.util.List;
import org.sid.workspace_service.dto.AuthenticatedUser;
import org.sid.workspace_service.dto.ProfileResponse;
import org.sid.workspace_service.exception.ProfileNotFoundException;
import org.sid.workspace_service.mapper.ProfileMapper;
import org.sid.workspace_service.entity.WorkspaceProfile;
import org.sid.workspace_service.repository.ProfileRepository;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.stereotype.Service;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

@Service
public class ProfileService {
    private final ProfileRepository repository;
    private final TransactionTemplate transactions;
    public ProfileService(ProfileRepository repository, PlatformTransactionManager manager) {
        this.repository = repository; this.transactions = new TransactionTemplate(manager);
    }
    public ProfileResponse sync(AuthenticatedUser identity) {
        UUID id = identity.id();
        for (int attempt = 0; attempt < 3; attempt++) {
            try {
                return transactions.execute(status -> {
                    WorkspaceProfile profile = repository.findById(id)
                            .orElseGet(() -> new WorkspaceProfile(id, identity.email(), identity.displayName()));
                    profile.syncEmail(identity.email());
                    // Linked Google identities may have a photo even when an older JWT omits it.
                    if(identity.avatarUrl()!=null)profile.syncAvatarUrl(identity.avatarUrl());
                    return ProfileMapper.toResponse(repository.saveAndFlush(profile));
                });
            } catch (DataIntegrityViolationException | ObjectOptimisticLockingFailureException conflict) {
                // Retry in a new transaction if two tabs create/update the same identity together.
                if (attempt == 2) throw conflict;
            }
        }
        throw new IllegalStateException("Profile synchronization failed");
    }
    public ProfileResponse me(UUID userId) {
        return repository.findById(userId)
                .map(ProfileMapper::toResponse)
                .orElseThrow(ProfileNotFoundException::new);
    }

    public List<ProfileResponse> search(String query) {
        String term = query == null ? "" : query.trim();
        if (term.length() < 2) return List.of();
        return repository.findByDisplayNameContainingIgnoreCaseOrEmailContainingIgnoreCase(
                        term, term, PageRequest.of(0, 20, Sort.by("displayName").ascending()))
                .map(ProfileMapper::toResponse)
                .toList();
    }
}
