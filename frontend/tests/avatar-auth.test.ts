import '@angular/compiler';
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { Injector, NgZone } from '@angular/core';
import { AuthService, authErrorMessage, SUPABASE_CLIENT_FACTORY } from '../src/app/core/auth/auth.service';
import { accountAvatar, safeAvatarUrl } from '../src/app/shared/profile-avatar';
function client(google: boolean, linked=false) {
 const previousFetch=globalThis.fetch;const previousLocation=Object.getOwnPropertyDescriptor(globalThis,'location');
 const calls: any[]=[];const user={id:'own-user',user_metadata:{full_name:'Membre'},identities:linked?[{provider:'google'}]:[]};
 const auth={getSession:async()=>({data:{session:{user}},error:null}),onAuthStateChange:()=>{},linkIdentity:async(options:unknown)=>{calls.push(options);return {error:null};},refreshSession:async()=>({data:{session:{user:{...user,user_metadata:{avatar_url:'https://lh3.googleusercontent.com/photo'}}}},error:null})};
 globalThis.fetch=async(url:any)=>new Response(JSON.stringify(String(url).endsWith('/settings')?{external:{google}}:{supabaseUrl:'https://unit.supabase.co',supabasePublishableKey:'sb_publishable_unit'}));
 Object.defineProperty(globalThis,'location',{configurable:true,value:{origin:'https://meshx.example'}});
 const injector=Injector.create({providers:[AuthService,{provide:NgZone,useValue:{run:(fn:()=>void)=>fn()}},{provide:SUPABASE_CLIENT_FACTORY,useValue:()=>({auth})}]});
 return {service:injector.get(AuthService),calls,destroy:()=>{injector.destroy();globalThis.fetch=previousFetch;if(previousLocation)Object.defineProperty(globalThis,'location',previousLocation);else Reflect.deleteProperty(globalThis,'location');}};
}
test('Google photo reports disabled provider and never switches an email account',async()=>{const f=client(false);try{await assert.rejects(f.service.useGooglePhoto(),(error:any)=>error.code==='google_photo_disabled');assert.equal(f.calls.length,0);assert.equal(f.service.user()?.id,'own-user');}finally{f.destroy();}});
test('Google photo links the provider to the current user with the existing callback',async()=>{const f=client(true);try{assert.equal(await f.service.useGooglePhoto(),false);assert.equal(f.calls[0].provider,'google');assert.equal(f.calls[0].options.redirectTo,'https://meshx.example/auth/callback');assert.equal(f.service.user()?.id,'own-user');}finally{f.destroy();}});
test('Google photo refreshes an already linked identity and exposes its real picture',async()=>{const f=client(false,true);try{assert.equal(await f.service.useGooglePhoto(),true);assert.equal(accountAvatar(f.service.user()),'https://lh3.googleusercontent.com/photo');assert.equal(f.calls.length,0);}finally{f.destroy();}});
test('avatars reject unsafe sources and use the linked Google picture',()=>{assert.equal(safeAvatarUrl('javascript:alert(1)'),null);assert.equal(safeAvatarUrl('http://example.test/photo'),null);assert.equal(accountAvatar({identities:[{identity_data:{picture:'https://lh3.googleusercontent.com/picture'}}]}),'https://lh3.googleusercontent.com/picture');});

test('Google OAuth errors identify the missing secret without exposing other details',()=>{assert.match(authErrorMessage({code:'validation_failed',message:'Unsupported provider: missing OAuth secret'}),/Client Secret Google manque/);assert.equal(authErrorMessage({code:'validation_failed',message:'private backend details'}),'Vérifiez les informations saisies et réessayez.');});
