import { Component, inject } from '@angular/core';
import { Icon } from '../../../../shared/icon';
import { ProjectContextStore } from '../../services/project-context.store';
@Component({ selector: 'pm-project-settings', imports: [Icon], templateUrl: './project-settings.html' })
export class ProjectSettings { readonly context = inject(ProjectContextStore); }
