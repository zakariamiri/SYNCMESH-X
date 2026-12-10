package org.sid.workspace_service;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
@SpringBootTest(properties={"spring.config.import=","spring.cloud.config.enabled=false"}) @AutoConfigureMockMvc @ActiveProfiles("test") @Transactional
class ProfilePhotoIntegrationTests {
 @Autowired MockMvc mvc;
 @Test void savesLinkedGooglePhotoForJwtOwnerAndRetainsItWhenOlderTokenOmitsPhoto()throws Exception{
  UUID user=UUID.randomUUID();String photo="https://lh3.googleusercontent.com/linked-google-photo";
  var actor=jwt().jwt(j->j.subject(user.toString()).claim("email","photo@example.test").claim("user_metadata",Map.of("full_name","Photo Test")));
  mvc.perform(post("/api/workspace/me").with(actor).contentType("application/json").content("{\"avatarUrl\":\""+photo+"\",\"id\":\""+UUID.randomUUID()+"\"}"))
   .andExpect(status().isOk()).andExpect(jsonPath("$.id").value(user.toString())).andExpect(jsonPath("$.avatarUrl").value(photo));
  mvc.perform(post("/api/workspace/me").with(actor)).andExpect(status().isOk()).andExpect(jsonPath("$.avatarUrl").value(photo));
  mvc.perform(get("/api/workspace/me").with(actor)).andExpect(status().isOk()).andExpect(jsonPath("$.avatarUrl").value(photo));
 }
 @Test void rejectsUnsafeAvatarSourcesAndRequiresAuthentication()throws Exception{
  var actor=jwt().jwt(j->j.subject(UUID.randomUUID().toString()));
  for(String url:List.of("javascript:alert(1)","http://example.test/photo","https://user:password@example.test/photo","not a url")){
   mvc.perform(post("/api/workspace/me").with(actor).contentType("application/json").content("{\"avatarUrl\":\""+url+"\"}")).andExpect(status().isBadRequest());
  }
  mvc.perform(post("/api/workspace/me").contentType("application/json").content("{\"avatarUrl\":\"https://lh3.googleusercontent.com/photo\"}")).andExpect(status().isUnauthorized());
 }
}
