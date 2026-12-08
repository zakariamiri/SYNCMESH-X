import { Component, input, output } from '@angular/core';
import { Icon } from '../../../shared/icon';
@Component({ selector: 'pm-project-empty', imports: [Icon], templateUrl: './project-empty.html' })
export class ProjectEmpty { readonly filtered = input(false); readonly archived = input(false); readonly canCreate = input(false); readonly create = output<void>(); readonly reset = output<void>(); }
