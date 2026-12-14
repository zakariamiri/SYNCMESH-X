package org.sid.file_service.config;

import io.minio.MinioClient;
import java.net.MalformedURLException;
import java.net.URI;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnExpression;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration(proxyBeanMethods = false)
public class MinioConfig {

    @Bean
    @ConditionalOnExpression("T(org.springframework.util.StringUtils).hasText(@environment.getProperty('minio.endpoint'))")
    MinioClient minioClient(
            @Value("${minio.endpoint}") String endpoint,
            @Value("${minio.access-key}") String accessKey,
            @Value("${minio.secret-key}") String secretKey,
            @Value("${minio.region:}") String region) throws MalformedURLException {
        if (accessKey.isBlank() || secretKey.isBlank()) {
            throw new IllegalStateException("MINIO_ACCESS_KEY and MINIO_SECRET_KEY are required with MINIO_ENDPOINT");
        }
        var builder = MinioClient.builder().credentials(accessKey, secretKey);
        if (!region.isBlank()) {
            builder.region(region);
        }

        URI uri = URI.create(endpoint);
        String path = uri.getRawPath();
        if (path != null && !path.isEmpty() && !path.equals("/")) {
            if (!uri.isAbsolute() || uri.getHost() == null || uri.getRawUserInfo() != null
                    || uri.getRawQuery() != null || uri.getRawFragment() != null
                    || !("http".equals(uri.getScheme()) || "https".equals(uri.getScheme()))) {
                throw new IllegalArgumentException("The S3 endpoint must be an HTTP(S) URL without credentials, query or fragment");
            }
            if (region.isBlank()) {
                throw new IllegalStateException("MINIO_REGION is required for an S3 endpoint with a path");
            }
            // The URL overload retains the prefix used to build and sign each request.
            MinioClient client = builder.endpoint(uri.toURL()).build();
            client.disableVirtualStyleEndpoint();
            return client;
        }
        return builder.endpoint(endpoint).build();
    }
}
