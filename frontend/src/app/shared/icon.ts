import { Component, input } from '@angular/core';
import { LucideDynamicIcon, LucideMail, LucideLockKeyhole, LucideEye, LucideEyeOff, LucideUserRound, LucideCheck, LucideCircleCheck, LucideShieldCheck, LucideLoaderCircle, LucideFileText, LucideColumns3, LucideUsersRound, LucidePlus, LucideChevronDown, LucideEllipsis, LucideMessageSquare, LucidePaperclip, LucideLogOut, LucideLayoutDashboard, LucideFolderOpen, LucideCircleAlert, LucideCloudCheck, LucideCheckCheck, LucideCalendarDays, LucideSearch } from '@lucide/angular';
const icons = { mail: LucideMail, lock: LucideLockKeyhole, eye: LucideEye, eyeOff: LucideEyeOff, user: LucideUserRound, check: LucideCheck, circleCheck: LucideCircleCheck, shield: LucideShieldCheck, loader: LucideLoaderCircle, document: LucideFileText, board: LucideColumns3, users: LucideUsersRound, plus: LucidePlus, chevron: LucideChevronDown, more: LucideEllipsis, comment: LucideMessageSquare, attachment: LucidePaperclip, logout: LucideLogOut, dashboard: LucideLayoutDashboard, folder: LucideFolderOpen, alert: LucideCircleAlert, cloud: LucideCloudCheck, checks: LucideCheckCheck, calendar: LucideCalendarDays, search: LucideSearch };
@Component({
  selector: 'app-icon', imports: [LucideDynamicIcon],
  template: `<svg [lucideIcon]="icons[name()]" [size]="size()" [strokeWidth]="1.7"></svg>`,
  host: { 'aria-hidden': 'true', '[style.display]': '"inline-flex"', '[style.flex-shrink]': '"0"' }
})
export class Icon { readonly name = input.required<keyof typeof icons>(); readonly size = input(20); readonly icons = icons; }
