package org.sid.file_service.config;

import static org.assertj.core.api.Assertions.assertThat;

import com.sun.net.httpserver.HttpServer;
import io.minio.GetObjectArgs;
import io.minio.PutObjectArgs;
import java.io.ByteArrayInputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import org.junit.jupiter.api.Test;

class MinioConfigTests {
    @Test
    void uploadsAndDownloadsUsingTheEndpointPrefixAndConfiguredRegion() throws Exception {
        byte[] content = "test upload".getBytes(StandardCharsets.UTF_8);
        var requests = Collections.synchronizedList(new ArrayList<String>());
        var signatures = Collections.synchronizedList(new ArrayList<String>());
        var uploaded = Collections.synchronizedList(new ArrayList<byte[]>());
        var server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", exchange -> {
            try (exchange) {
                String method = exchange.getRequestMethod();
                requests.add(method + " " + exchange.getRequestURI().getRawPath());
                signatures.add(exchange.getRequestHeaders().getFirst("Authorization"));
                exchange.getResponseHeaders().set("ETag", "\"test\"");
                if (method.equals("PUT")) {
                    uploaded.add(exchange.getRequestBody().readAllBytes());
                    exchange.sendResponseHeaders(200, -1);
                } else {
                    exchange.sendResponseHeaders(200, content.length);
                    exchange.getResponseBody().write(content);
                }
            }
        });
        server.start();
        try (var client = new MinioConfig().minioClient(
                "http://127.0.0.1:" + server.getAddress().getPort() + "/storage/v1/s3",
                "test-access-key", "test-secret-key", "eu-north-1")) {
            client.putObject(PutObjectArgs.builder().bucket("syncmesh-files").object("file-id")
                    .stream(new ByteArrayInputStream(content), (long) content.length, -1L).build());
            try (var response = client.getObject(GetObjectArgs.builder()
                    .bucket("syncmesh-files").object("file-id").build())) {
                assertThat(response.readAllBytes()).isEqualTo(content);
            }

            assertThat(uploaded).singleElement().isEqualTo(content);
            assertThat(requests).containsExactlyElementsOf(List.of(
                    "PUT /storage/v1/s3/syncmesh-files/file-id",
                    "GET /storage/v1/s3/syncmesh-files/file-id"));
            assertThat(signatures).allSatisfy(signature -> assertThat(signature).contains("/eu-north-1/s3/aws4_request"));
        } finally {
            server.stop(0);
        }
    }
}
