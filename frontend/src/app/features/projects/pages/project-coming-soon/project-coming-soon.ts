import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Icon } from '../../../../shared/icon';
import { PROJECT_NAVIGATION } from '../../models/project-navigation';
import { ProjectContextStore } from '../../services/project-context.store';
@Component({ selector: 'pm-project-coming-soon', imports: [RouterLink, Icon], templateUrl: './project-coming-soon.html' })
export class ProjectComingSoon {
 readonly context = inject(ProjectContextStore);
 private readonly route = inject(ActivatedRoute); private readonly data = toSignal(this.route.data, { initialValue: this.route.snapshot.data });
 readonly section = computed(() => PROJECT_NAVIGATION.find(section => section.path === this.data()['module']) ?? PROJECT_NAVIGATION[0]);
}
