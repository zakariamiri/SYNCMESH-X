import { Component, ViewEncapsulation } from '@angular/core';
import { RouterOutlet } from '@angular/router';

@Component({
  selector: 'app-workspace-feature', imports: [RouterOutlet], template: '<router-outlet />',
  styleUrls: ['./styles/tokens-controls.css', './styles/collection.css', './styles/feedback.css', './styles/layout.css', './styles/pages.css', './styles/dialogs.css', './styles/responsive.css', './styles/filters.css'],
  encapsulation: ViewEncapsulation.None
})
export class WorkspaceFeature {}
