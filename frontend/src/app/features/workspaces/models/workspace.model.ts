export type WorkspaceRole = 'OWNER' | 'ADMIN' | 'MEMBER' | 'VIEWER';
// Older identity tokens remain readable; the editor offers only brand colors.
export type WorkspaceColor = 'forest' | 'sage' | 'mint' | 'olive' | 'emerald' | 'sand' | 'cream' | 'orange' | 'terracotta' | 'stone' | 'slate' | 'blue' | 'amber' | 'clay';
export type WorkspaceIcon = 'initials' | 'users' | 'layers' | 'briefcase' | 'globe' | 'folder' | 'document' | 'calendar' | 'board' | 'shield';
export interface Workspace {
  id: string; name: string; description: string; color: WorkspaceColor; icon: WorkspaceIcon;
  archived: boolean; ownerId: string; ownerName: string; memberCount: number; role: WorkspaceRole;
  createdAt: string; updatedAt: string; version: number;
}
export interface WorkspaceInput { name: string; description: string; color: WorkspaceColor; icon: WorkspaceIcon; version?: number; }
export interface WorkspaceMember { avatarUrl?: string | null; userId: string; displayName: string; email: string | null; role: WorkspaceRole; status: 'ACTIVE'; joinedAt: string; }
export interface WorkspaceInvitation { id: string; workspaceId: string; workspaceName: string; email: string; role: WorkspaceRole; status: 'PENDING'; createdAt: string; expiresAt: string; }
export const ROLE_LABELS: Record<WorkspaceRole, string> = { OWNER: 'Propriétaire', ADMIN: 'Administrateur', MEMBER: 'Membre', VIEWER: 'Lecteur' };
export const WORKSPACE_COLORS: WorkspaceColor[] = ['forest', 'sage', 'mint', 'olive', 'emerald', 'sand', 'cream', 'amber', 'orange', 'terracotta', 'clay', 'stone'];
export const WORKSPACE_ICONS: { value: WorkspaceIcon; label: string }[] = [
  { value: 'initials', label: 'Initiales' }, { value: 'users', label: 'Équipe' }, { value: 'layers', label: 'Calques' },
  { value: 'briefcase', label: 'Mallette' }, { value: 'globe', label: 'Globe' },
  { value: 'folder', label: 'Dossier' }, { value: 'document', label: 'Document' }, { value: 'calendar', label: 'Calendrier' },
  { value: 'board', label: 'Tableau' }, { value: 'shield', label: 'Protection' }
];
export function initials(name: string): string { return name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join('').toUpperCase() || 'X'; }
export function canManage(workspace: Workspace | null): boolean { return !!workspace && !workspace.archived && (workspace.role === 'OWNER' || workspace.role === 'ADMIN'); }
