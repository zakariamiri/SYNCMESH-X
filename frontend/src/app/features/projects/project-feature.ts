import { Component, ViewEncapsulation } from '@angular/core';
import { RouterOutlet } from '@angular/router';
@Component({ selector: 'pm-feature', imports: [RouterOutlet], template: '<router-outlet />', styleUrl: './projects.css', encapsulation: ViewEncapsulation.None })
export class ProjectFeature {}
