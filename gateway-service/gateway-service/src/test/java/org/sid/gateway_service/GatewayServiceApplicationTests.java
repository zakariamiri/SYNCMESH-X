package org.sid.gateway_service;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.cloud.gateway.route.RouteLocator;
import org.springframework.mock.http.server.reactive.MockServerHttpRequest;
import org.springframework.mock.web.server.MockServerWebExchange;
import reactor.core.publisher.Mono;
import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(properties = {"spring.config.import=", "spring.cloud.config.enabled=false", "eureka.client.enabled=false"})
class GatewayServiceApplicationTests {

    @Autowired RouteLocator routes;

    @Test
    void routesProfileAndWorkspaceManagementToWorkspaceService() {
        var workspace = routes.getRoutes().filter(route -> route.getId().equals("workspace-api")).blockFirst();
        assertNotNull(workspace);
        for (String path : new String[] {"/api/workspace/me", "/api/workspaces", "/api/workspaces/space-a/members"}) {
            var request = MockServerWebExchange.from(MockServerHttpRequest.get(path));
            assertEquals(Boolean.TRUE, Mono.from(workspace.getPredicate().apply(request)).block(), path);
        }
        assertEquals(Boolean.FALSE, Mono.from(workspace.getPredicate().apply(
                MockServerWebExchange.from(MockServerHttpRequest.get("/api/meetings")))).block());
    }

	@Test
	void contextLoads() {
	}

    @Test void nestedProjectPathsTakePriorityOverTheWorkspaceWildcard() {
        for (String path : new String[] {"/api/workspaces/space-a/projects", "/api/workspaces/space-a/projects/project-a", "/api/workspaces/space-a/projects/project-a/archive"}) {
            var request = MockServerWebExchange.from(MockServerHttpRequest.get(path));
            var selected = routes.getRoutes().sort(java.util.Comparator.comparingInt(org.springframework.cloud.gateway.route.Route::getOrder))
                    .filterWhen(route -> Mono.from(route.getPredicate().apply(request))).blockFirst();
            assertNotNull(selected);
            assertEquals("project-api", selected.getId(), path);
        }
    }

}
