import { Component, input, output } from '@angular/core';
import { Icon } from '../../../shared/icon';
import { ProjectStatus } from '../models/project.model';
@Component({ selector: 'pm-project-filters', imports: [Icon], templateUrl: './project-filters.html' })
export class ProjectFilters { readonly search = input(''); readonly status = input<ProjectStatus>('ACTIVE'); readonly sort = input('updatedAt,desc'); readonly searchChanged = output<string>(); readonly statusChanged = output<ProjectStatus>(); readonly sortChanged = output<string>(); }
