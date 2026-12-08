package org.sid.file_service;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.RETURNS_DEEP_STUBS;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import io.minio.GetObjectResponse;
import io.minio.MinioClient;
import io.minio.errors.ErrorResponseException;
import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.UUID;
import okhttp3.Headers;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.sid.file_service.repository.FileMetadataRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("standalone")
class FileOwnershipTests {
    private static final UUID OWNER = UUID.randomUUID();
    private static final UUID OTHER_USER = UUID.randomUUID();
    private static final UUID FILE = UUID.randomUUID();
    private static final String BUCKET = "syncmesh-files";

    @Autowired
    private MockMvc mvc;
    @MockitoBean
    private JwtDecoder jwtDecoder;
    @MockitoBean
    private FileMetadataRepository repository;
    @MockitoBean
    private MinioClient storage;

    @BeforeEach
    void configureUsers() {
        when(jwtDecoder.decode("owner")).thenReturn(jwt("owner", OWNER));
        when(jwtDecoder.decode("other")).thenReturn(jwt("other", OTHER_USER));
        when(repository.isOwned(FILE, OWNER, BUCKET)).thenReturn(true);
        when(repository.canRead(FILE, OWNER, BUCKET)).thenReturn(true);
    }

    @Test
    void rejectsRequestsWithoutABearerToken() throws Exception {
        mvc.perform(get("/files")).andExpect(status().isUnauthorized());
        verifyNoInteractions(repository, storage);
    }

    @Test
    void preventsAnotherUserFromDownloadingOrChangingTheFile() throws Exception {
        mvc.perform(get("/files/{id}", FILE).header(HttpHeaders.AUTHORIZATION, "Bearer other"))
                .andExpect(status().isNotFound());
        mvc.perform(delete("/files/{id}", FILE).header(HttpHeaders.AUTHORIZATION, "Bearer other"))
                .andExpect(status().isNotFound());
        mvc.perform(post("/files/trash/{id}/restore", FILE).header(HttpHeaders.AUTHORIZATION, "Bearer other"))
                .andExpect(status().isNotFound());
        mvc.perform(delete("/files/trash/{id}", FILE).header(HttpHeaders.AUTHORIZATION, "Bearer other"))
                .andExpect(status().isNotFound());
        mvc.perform(post("/files/{id}/shares", FILE).param("recipientId", OWNER.toString())
                        .header(HttpHeaders.AUTHORIZATION, "Bearer other"))
                .andExpect(status().isNotFound());
        mvc.perform(delete("/files/{id}/shares/{recipientId}", FILE, OTHER_USER)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer other"))
                .andExpect(status().isNotFound());
        verifyNoInteractions(storage);
    }

    @Test
    void listsOnlyFilesAssignedToTheAuthenticatedUser() throws Exception {
        when(repository.accessibleFiles(OTHER_USER, BUCKET)).thenReturn(List.of());
        when(storage.listObjects(any())).thenReturn(List.of());

        mvc.perform(get("/files").header(HttpHeaders.AUTHORIZATION, "Bearer other"))
                .andExpect(status().isOk())
                .andExpect(content().json("[]"));
        verify(repository).accessibleFiles(OTHER_USER, BUCKET);
    }

    @Test
    void recordsTheAuthenticatedUserAsOwnerAtUpload() throws Exception {
        var file = new MockMultipartFile("file", "example.txt", "text/plain", new byte[] {42});
        mvc.perform(multipart("/files").file(file).param("ownerId", OTHER_USER.toString())
                        .header(HttpHeaders.AUTHORIZATION, "Bearer owner"))
                .andExpect(status().isCreated());
        verify(repository).insert(any(UUID.class), eq(OWNER), eq(BUCKET), eq("example.txt"), eq(1L));
    }

    @Test
    void letsTheOwnerDownloadTheFile() throws Exception {
        allowStoredFile();
        mvc.perform(get("/files/{id}", FILE).header(HttpHeaders.AUTHORIZATION, "Bearer owner"))
                .andExpect(status().isOk())
                .andExpect(content().string("owned file"));
    }

    @Test
    void letsTheOwnerShareAndRemoveAccess() throws Exception {
        allowStoredFile();
        mvc.perform(post("/files/{id}/shares", FILE).param("recipientId", OTHER_USER.toString())
                        .header(HttpHeaders.AUTHORIZATION, "Bearer owner"))
                .andExpect(status().isNoContent());
        verify(repository).share(FILE, OWNER, OTHER_USER);
        mvc.perform(delete("/files/{id}/shares/{recipientId}", FILE, OTHER_USER)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer owner"))
                .andExpect(status().isNoContent());
        verify(repository).revoke(FILE, OWNER, OTHER_USER);
    }

    @Test
    void letsARecipientDownloadButNotDeleteASharedFile() throws Exception {
        allowStoredFile();
        when(repository.canRead(FILE, OTHER_USER, BUCKET)).thenReturn(true);
        mvc.perform(get("/files/{id}", FILE).header(HttpHeaders.AUTHORIZATION, "Bearer other"))
                .andExpect(status().isOk())
                .andExpect(content().string("owned file"));
        mvc.perform(delete("/files/{id}", FILE).header(HttpHeaders.AUTHORIZATION, "Bearer other"))
                .andExpect(status().isNotFound());
    }

    private void allowStoredFile() throws Exception {
        ErrorResponseException missingMarker = mock(ErrorResponseException.class, RETURNS_DEEP_STUBS);
        when(missingMarker.errorResponse().code()).thenReturn("NoSuchKey");
        when(storage.statObject(argThat(args -> args.object().startsWith(".trash/")))).thenThrow(missingMarker);
        byte[] bytes = "owned file".getBytes(StandardCharsets.UTF_8);
        when(storage.getObject(argThat(args -> args.object().equals(FILE.toString()))))
                .thenReturn(new GetObjectResponse(new Headers.Builder().build(), BUCKET, "us-east-1",
                        FILE.toString(), new ByteArrayInputStream(bytes)));

    }

    private static Jwt jwt(String token, UUID subject) {
        return Jwt.withTokenValue(token).header("alg", "RS256").subject(subject.toString()).build();
    }
}
