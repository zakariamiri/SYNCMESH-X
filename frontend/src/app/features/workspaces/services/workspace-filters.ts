import { Workspace, WorkspaceRole } from '../models/workspace.model';

export interface WorkspaceFilters {
  search: string;
  archived: boolean;
  role: WorkspaceRole | '';
  createdFrom: string;
  createdTo: string;
  sort: string;
}

const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('fr').trim();
function localDay(value: string): string {
  const date = new Date(value);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function filterWorkspaces(workspaces: Workspace[], filters: WorkspaceFilters): Workspace[] {
  const search = normalize(filters.search);
  return workspaces.filter(workspace => {
    const day = localDay(workspace.createdAt);
    return workspace.archived === filters.archived
      && normalize(workspace.name).includes(search)
      && (!filters.role || workspace.role === filters.role)
      && (!filters.createdFrom || day >= filters.createdFrom)
      && (!filters.createdTo || day <= filters.createdTo);
  }).sort((a, b) => {
    switch (filters.sort) {
      case 'name': return a.name.localeCompare(b.name, 'fr', { sensitivity: 'base', numeric: true });
      case 'name-desc': return b.name.localeCompare(a.name, 'fr', { sensitivity: 'base', numeric: true });
      case 'created': return Date.parse(b.createdAt) - Date.parse(a.createdAt);
      case 'oldest': return Date.parse(a.createdAt) - Date.parse(b.createdAt);
      default: return Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
    }
  });
}
