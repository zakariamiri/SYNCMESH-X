import { DatePipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icon } from '../../../../shared/icon';
import { ProjectContextStore } from '../../services/project-context.store';
@Component({ selector: 'pm-project-overview', imports: [DatePipe, RouterLink, Icon], templateUrl: './project-overview.html' })
export class ProjectOverview { readonly context = inject(ProjectContextStore); }
