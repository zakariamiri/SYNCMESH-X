export type ProjectStatus = 'ACTIVE' | 'ARCHIVED';
export interface ProjectScope { workspaceId: string; projectId: string; }
export interface Project { id: string; workspaceId: string; name: string; description: string; status: ProjectStatus; createdBy: string; creatorName: string; createdAt: string; updatedAt: string; version: number; canManage: boolean; canDelete: boolean; progress: number | null; }
export interface ProjectInput { name: string; description: string; progress?: number | null; clearProgress?: boolean; }
export interface ProjectQuery { search: string; status: ProjectStatus; page: number; size: number; sort: string; }
export interface ProjectPage { content: Project[]; number: number; size: number; totalElements: number; totalPages: number; canManage: boolean; workspaceArchived: boolean; teams: Record<string, ProjectTeamPreview>; }

export interface ProjectPerson { avatarUrl?: string | null; userId: string; displayName: string; email: string; workspaceRole: string; assigned: boolean; assignedAt: string | null; automaticAccess: boolean; }
export interface ProjectTeam { project: Project; people: ProjectPerson[]; }

export interface ProjectParticipantPreview { avatarUrl?: string | null; userId: string; displayName: string; }
export interface ProjectTeamPreview { totalMembers: number; members: ProjectParticipantPreview[]; }
