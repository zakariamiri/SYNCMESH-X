import { Component, computed, input, signal } from '@angular/core';
import { initials } from '../features/workspaces/models/workspace.model';
export function safeAvatarUrl(value: unknown): string | null {
 if (typeof value !== 'string' || value.length > 2048) return null;
 try { const url = new URL(value); return url.protocol === 'https:' && !url.username && !url.password ? url.href : null; } catch { return null; }
}
export function accountAvatar(user: { user_metadata?: Record<string, unknown>; identities?: { identity_data?: Record<string, unknown> }[] } | null | undefined): string | null {
 const metadata=user?.user_metadata;const sources=[metadata?.['avatar_url'],metadata?.['picture'],...(user?.identities ?? []).flatMap(identity=>[identity.identity_data?.['avatar_url'],identity.identity_data?.['picture']])];
 return sources.map(safeAvatarUrl).find(Boolean) ?? null;
}
@Component({selector:'app-profile-avatar',template: `@if (photo(); as source) { <img [src]="source" alt="" referrerpolicy="no-referrer" (error)="failed.set(source)" /> } @else { {{ letters() }} }`,styles: `:host{display:inline-grid;place-items:center;flex-shrink:0;border-radius:50%;overflow:hidden;background:inherit;color:inherit;font-size:inherit;font-weight:inherit;width:100%;height:100%;}img{display:block;width:100%;height:100%;object-fit:cover;}`})
export class ProfileAvatar {
 readonly name=input('Membre MeshX');readonly url=input<string|null|undefined>(null);readonly failed=signal('');
 readonly letters=computed(()=>initials(this.name()));readonly photo=computed(()=>{const url=safeAvatarUrl(this.url());return url && url!==this.failed()?url:null;});
}
