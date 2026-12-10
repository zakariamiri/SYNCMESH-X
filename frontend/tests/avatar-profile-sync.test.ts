import '@angular/compiler';
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { Injector } from '@angular/core';
import { AuthService } from '../src/app/core/auth/auth.service';
import { WorkspaceApi } from '../src/app/core/workspace/workspace-api';
async function sync(user:any,action:(calls:RequestInit[])=>void){
 const original=globalThis.fetch;const calls:RequestInit[]=[];
 globalThis.fetch=async(_url,options)=>{calls.push(options!);return new Response(JSON.stringify({id:user.id,displayName:'Test'}));};
 const injector=Injector.create({providers:[WorkspaceApi,{provide:AuthService,useValue:{user:()=>user,accessToken:async()=>'test-bearer',apiBaseUrl:()=>''}}]});
 try{await injector.get(WorkspaceApi).syncProfile();action(calls);}finally{injector.destroy();globalThis.fetch=original;}
}
test('profile sync sends the linked Google photo without trusting a client supplied identity',async()=>{
 await sync({id:'actor',identities:[{provider:'google',identity_data:{picture:'https://lh3.googleusercontent.com/actor'}}]},calls=>{
  assert.deepEqual(JSON.parse(calls[0].body as string),{avatarUrl:'https://lh3.googleusercontent.com/actor'});
  assert.equal((calls[0].headers as any).Authorization,'Bearer test-bearer');
 });
});
test('profile sync preserves the existing no-body request for an account without a safe photo',async()=>{
 await sync({id:'actor',user_metadata:{avatar_url:'javascript:alert(1)'}},calls=>assert.equal(calls[0].body,undefined));
});
