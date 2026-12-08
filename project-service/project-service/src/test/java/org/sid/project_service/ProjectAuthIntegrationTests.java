package org.sid.project_service;
import com.nimbusds.jose.*;
import com.nimbusds.jose.crypto.RSASSASigner;
import com.nimbusds.jose.jwk.*;
import com.nimbusds.jose.jwk.gen.RSAKeyGenerator;
import com.nimbusds.jwt.*;
import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.*;
import org.junit.jupiter.api.*;
import org.sid.project_service.client.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.*;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
@SpringBootTest(properties={"spring.config.import=","spring.cloud.config.enabled=false"}) @AutoConfigureMockMvc @ActiveProfiles("test")
class ProjectAuthIntegrationTests {
 static final String ISSUER="https://identity.example/auth/v1";
 static final UUID USER=UUID.randomUUID(),WORKSPACE=UUID.randomUUID();
 static final RSAKey KEY;static final HttpServer JWKS;
 static {try {KEY=new RSAKeyGenerator(2048).keyID("project-test").generate();JWKS=HttpServer.create(new InetSocketAddress("127.0.0.1",0),0);JWKS.createContext("/keys",exchange->{byte[] body=new JWKSet(KEY.toPublicJWK()).toString().getBytes(StandardCharsets.UTF_8);exchange.getResponseHeaders().set("Content-Type","application/json");exchange.sendResponseHeaders(200,body.length);try(var out=exchange.getResponseBody()){out.write(body);}});JWKS.start();}catch(Exception error){throw new ExceptionInInitializerError(error);}}
 @DynamicPropertySource static void config(DynamicPropertyRegistry properties){properties.add("spring.security.oauth2.resourceserver.jwt.issuer-uri",()->ISSUER);properties.add("spring.security.oauth2.resourceserver.jwt.jwk-set-uri",()->"http://127.0.0.1:"+JWKS.getAddress().getPort()+"/keys");}
 @Autowired MockMvc mvc;@MockitoBean WorkspaceClient workspaces;
 @BeforeEach void permission(){when(workspaces.permissions(any(),any())).thenReturn(new WorkspacePermission(WORKSPACE,USER,"Studio","OWNER",false,true,true,java.time.Instant.EPOCH));}
 @AfterAll static void stop(){JWKS.stop(0);}
 String path(){return "/api/workspaces/"+WORKSPACE+"/projects";}
 String token(Map<String,Object> overrides,RSAKey key)throws Exception {
  var claims=new JWTClaimsSet.Builder().issuer(ISSUER).subject(USER.toString()).audience("authenticated").issueTime(Date.from(Instant.now().minusSeconds(1))).expirationTime(Date.from(Instant.now().plusSeconds(300))).claim("role","authenticated");overrides.forEach(claims::claim);
  var signed=new SignedJWT(new JWSHeader.Builder(JWSAlgorithm.RS256).keyID(KEY.getKeyID()).build(),claims.build());signed.sign(new RSASSASigner(key));return signed.serialize();
 }
 @Test void acceptsOnlyAValidSignedUser()throws Exception {mvc.perform(get(path()).header("Authorization","Bearer "+token(Map.of(),KEY))).andExpect(status().isOk());}
 @Test void rejectsMissingForgedAndExpiredTokens()throws Exception {
  mvc.perform(get(path())).andExpect(status().isUnauthorized());
  mvc.perform(get(path()).header("Authorization","Bearer invalid")).andExpect(status().isUnauthorized());
  mvc.perform(get(path()).header("Authorization","Bearer "+token(Map.of(),new RSAKeyGenerator(2048).generate()))).andExpect(status().isUnauthorized());
  mvc.perform(get(path()).header("Authorization","Bearer "+token(Map.of("iat",Date.from(Instant.now().minusSeconds(600)),"exp",Date.from(Instant.now().minusSeconds(300))),KEY))).andExpect(status().isUnauthorized());
 }
 @Test void validatesIssuerAudienceRoleUuidAndAnonymousFlag()throws Exception {
  for(var claims:List.of(Map.<String,Object>of("iss","https://untrusted.example"),Map.<String,Object>of("aud","other"),Map.<String,Object>of("role","anon"),Map.<String,Object>of("sub","bad-id"),Map.<String,Object>of("is_anonymous",true))){mvc.perform(get(path()).header("Authorization","Bearer "+token(claims,KEY))).andExpect(status().isUnauthorized());}
 }
}
