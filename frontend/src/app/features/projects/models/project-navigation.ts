export const PROJECT_NAVIGATION = [
 { path: '', label: 'Vue d’ensemble', icon: 'dashboard', upcoming: false, adminOnly: false },
 { path: 'kanban', label: 'Kanban', icon: 'board', upcoming: false, adminOnly: false },
 { path: 'documents', label: 'Documents', icon: 'document', upcoming: false, adminOnly: false },
 { path: 'files', label: 'Fichiers', icon: 'folder', upcoming: false, adminOnly: false },
 { path: 'meetings', label: 'Réunions', icon: 'calendar', upcoming: false, adminOnly: false },
 { path: 'members', label: 'Membres', icon: 'users', upcoming: false, adminOnly: true },
 { path: 'settings', label: 'Paramètres du projet', icon: 'settings', upcoming: false, adminOnly: false }
] as const;
export function projectNavigationFor(canManage: boolean) { return PROJECT_NAVIGATION.filter(section => !section.adminOnly || canManage); }
