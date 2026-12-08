import { DatePipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icon } from '../../../shared/icon';
import { WorkspaceProjectsPreview } from '../../projects/components/workspace-projects-preview';
import { WorkspaceIdentity } from '../components/workspace-identity';
import { canManage, ROLE_LABELS } from '../models/workspace.model';
import { WorkspaceStore } from '../services/workspace.store';
import { WorkspaceUi } from '../services/workspace-ui';
@Component({
  selector: 'app-workspace-overview', imports: [DatePipe, RouterLink, Icon, WorkspaceIdentity, WorkspaceProjectsPreview],
  template: `@if (store.current(); as workspace) {
    <div class="wm-page-heading"><div><p class="wm-eyebrow">VUE D’ENSEMBLE</p><h1 class="wm-title-accent">Bienvenue dans votre espace.</h1><p class="wm-page-description">Un point de départ commun pour votre équipe.</p></div>@if (canManage(workspace)) { <button class="wm-button wm-button-primary" (click)="ui.invite.set(workspace)"><app-icon name="plus" [size]="17" />Inviter des membres</button> }</div>
    <section class="wm-overview-card"><div class="wm-overview-identity"><wm-identity [name]="workspace.name" [color]="workspace.color" [icon]="workspace.icon" [large]="true" /><div><div class="wm-title-line"><h2>{{ workspace.name }}</h2><span class="wm-role-badge">{{ roles[workspace.role] }}</span></div><p>{{ workspace.description || 'Votre nouvel espace est prêt. Ajoutez une description pour partager sa raison d’être avec votre équipe.' }}</p></div>@if (canManage(workspace)) { <button class="wm-icon-button" aria-label="Modifier l’espace" title="Modifier l’espace" (click)="ui.editor.set(workspace)"><app-icon name="pencil" [size]="17" /></button> }</div><dl class="wm-workspace-facts"><div><dt><app-icon name="user" [size]="16" />Propriétaire</dt><dd>{{ workspace.ownerName }}</dd></div><div><dt><app-icon name="users" [size]="16" />Membres</dt><dd><a [routerLink]="['/workspaces', workspace.id, 'members']">{{ workspace.memberCount }} personne{{ workspace.memberCount > 1 ? 's' : '' }}<app-icon name="chevron" [size]="13" /></a></dd></div><div><dt><app-icon name="calendar" [size]="16" />Créé le</dt><dd>{{ workspace.createdAt | date:'dd/MM/yyyy' }}</dd></div></dl></section>
    <pm-workspace-projects [workspaceId]="workspace.id" />
    <div class="wm-overview-sections"><section class="wm-onboarding"><span class="wm-onboarding-icon"><app-icon name="users" [size]="24" /></span><h2>{{ workspace.memberCount === 1 ? 'Le début d’une belle collaboration.' : 'Votre équipe a sa place ici.' }}</h2><p>{{ workspace.memberCount === 1 ? 'Votre espace est créé. Invitez les personnes avec qui vous souhaitez avancer et choisissez leurs rôles.' : 'Retrouvez les personnes qui font vivre cet espace et gérez les accès de votre collectif.' }}</p><a class="wm-text-link" [routerLink]="['/workspaces', workspace.id, 'members']">{{ workspace.memberCount === 1 && canManage(workspace) ? 'Inviter mon équipe' : 'Voir les membres' }}<app-icon name="chevron" [size]="15" /></a></section><section class="wm-overview-settings"><span class="wm-onboarding-icon"><app-icon name="settings" [size]="23" /></span><h2>Un espace à votre image.</h2><p>Retrouvez les informations générales, l’identité visuelle et les options de gestion de votre espace.</p><a class="wm-text-link" [routerLink]="['/workspaces', workspace.id, 'settings']">Ouvrir les paramètres<app-icon name="chevron" [size]="15" /></a></section></div>
    <div class="wm-real-activity"><span class="wm-section-kicker">INFORMATIONS DE L’ESPACE</span><div><span class="wm-activity-dot"></span><p>Dernière mise à jour de cet espace</p><time>{{ workspace.updatedAt | date:'dd/MM/yyyy · HH:mm' }}</time></div></div>
  }`
})
export class WorkspaceOverview { readonly store = inject(WorkspaceStore); readonly ui = inject(WorkspaceUi); readonly roles = ROLE_LABELS; readonly canManage = canManage; }
