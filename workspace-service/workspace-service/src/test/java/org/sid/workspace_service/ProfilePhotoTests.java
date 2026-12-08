package org.sid.workspace_service;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.sid.workspace_service.mapper.AuthenticatedUserMapper;
import org.sid.workspace_service.mapper.ProfileMapper;
import org.sid.workspace_service.entity.WorkspaceProfile;
import org.springframework.security.oauth2.jwt.Jwt;
import static org.junit.jupiter.api.Assertions.*;
class ProfilePhotoTests {
 Jwt token(Map<String,Object> metadata){return Jwt.withTokenValue("verified-test").header("alg","RS256").subject(UUID.randomUUID().toString()).claim("user_metadata",metadata).build();}
 @Test void readsGooglePictureAndSynchronizesItsProfileResponse(){
  String url="https://lh3.googleusercontent.com/profile-photo";
  var identity=AuthenticatedUserMapper.from(token(Map.of("full_name","Zakaria Miri","picture",url)));
  var profile=new WorkspaceProfile(identity.id(),identity.email(),identity.displayName());profile.syncAvatarUrl(identity.avatarUrl());
  assertEquals(url,ProfileMapper.toResponse(profile).avatarUrl());
 }
 @Test void rejectsNonHttpsSourcesAndFallsBackToTheGooglePicture(){
  String url="https://lh3.googleusercontent.com/photo";
  assertEquals(url,AuthenticatedUserMapper.from(token(Map.of("avatar_url","javascript:alert(1)","picture",url))).avatarUrl());
  for(String invalid:new String[]{"http://example.test/photo","data:image/png;base64,abc","https://user:pass@example.test/photo","invalid"})assertNull(AuthenticatedUserMapper.from(token(Map.of("picture",invalid))).avatarUrl());
 }
}
