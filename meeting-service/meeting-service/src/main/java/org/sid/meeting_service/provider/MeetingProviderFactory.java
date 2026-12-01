package org.sid.meeting_service.provider;

import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

@Component
public class MeetingProviderFactory {

    private final Map<String, MeetingProviderClient> providers;

    public MeetingProviderFactory(
            List<MeetingProviderClient> providerClients) {

        this.providers = providerClients.stream()
                .collect(Collectors.toMap(
                        p -> p.getProviderName().toUpperCase(),
                        Function.identity()
                ));
    }

    public MeetingProviderClient getProvider(String providerName) {

        if (providerName == null || providerName.isBlank()) {
            throw new IllegalArgumentException("Meeting provider is required");
        }

        MeetingProviderClient provider =
                providers.get(providerName.toUpperCase());

        if (provider == null) {
            throw new IllegalArgumentException(
                    "Unsupported meeting provider: " + providerName
            );
        }

        return provider;
    }
}
