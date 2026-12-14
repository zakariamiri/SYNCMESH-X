import { Component, input } from '@angular/core';
import {
  LucideBell,
  LucideClock3,
  LucideSettings2,
  LucideChevronDown,
  LucideX,
  LucideArrowUpRight,
  LucideArchive,
  LucideTrash2,
  LucideSun,
  LucideMoon,
  LucideMenu,
  LucideLayers,
  LucideBriefcase,
  LucideGlobe,
  LucideLink,
  LucideArrowLeft,
  LucidePencil,
  LucideLayoutGrid,
  LucideList,
  LucideInbox,
  LucideRotateCcw,
  LucideCalendarClock
} from '@lucide/angular';
import { LucideAudioLines, LucideDownload, LucideImage, LucideRefreshCw, LucideTable2, LucideUpload } from '@lucide/angular';
import { LucideTextAlignStart, LucideTextAlignCenter, LucideTextAlignEnd } from '@lucide/angular';
import { LucideCode, LucideListOrdered, LucideQuote, LucideSquareCheck } from '@lucide/angular';
import { LucideDynamicIcon, LucideMail, LucideLockKeyhole, LucideEye, LucideEyeOff, LucideUserRound, LucideCheck, LucideCircleCheck, LucideShieldCheck, LucideLoaderCircle, LucideFileText, LucideColumns3, LucideUsersRound, LucidePlus, LucideChevronRight, LucideEllipsis, LucideMessageSquare, LucidePaperclip, LucideLogOut, LucideLayoutDashboard, LucideFolderOpen, LucideCircleAlert, LucideCloudCheck, LucideCheckCheck, LucideCalendarDays, LucideSearch,LucideDoorOpen } from '@lucide/angular';
const icons = { bell: LucideBell, clock: LucideClock3, settings: LucideSettings2, down: LucideChevronDown, close: LucideX, arrowUp: LucideArrowUpRight, archive: LucideArchive, trash: LucideTrash2, sun: LucideSun, moon: LucideMoon, menu: LucideMenu, layers: LucideLayers, briefcase: LucideBriefcase, globe: LucideGlobe, link: LucideLink, back: LucideArrowLeft, pencil: LucidePencil, grid: LucideLayoutGrid, list: LucideList, inbox: LucideInbox, restore: LucideRotateCcw, mail: LucideMail, lock: LucideLockKeyhole, eye: LucideEye, eyeOff: LucideEyeOff, user: LucideUserRound, check: LucideCheck, circleCheck: LucideCircleCheck, shield: LucideShieldCheck, loader: LucideLoaderCircle, document: LucideFileText, board: LucideColumns3, users: LucideUsersRound, plus: LucidePlus, chevron: LucideChevronRight, more: LucideEllipsis, comment: LucideMessageSquare, attachment: LucidePaperclip, logout: LucideLogOut, dashboard: LucideLayoutDashboard, folder: LucideFolderOpen, alert: LucideCircleAlert, cloud: LucideCloudCheck, checks: LucideCheckCheck, calendar: LucideCalendarDays, search: LucideSearch,doorOpen: LucideDoorOpen, ellipsis: LucideEllipsis,postpone: LucideCalendarClock,cancel: LucideX};
@Component({
  selector: 'app-icon', imports: [LucideDynamicIcon],
  template: `<svg [lucideIcon]="icons[name()]" [size]="size()" [strokeWidth]="1.7"></svg>`,
  host: { 'aria-hidden': 'true', '[style.display]': '"inline-flex"', '[style.flex-shrink]': '"0"' }
})
export class Icon {
  readonly icons = {
    ...icons,
    audio: LucideAudioLines, download: LucideDownload, image: LucideImage,
    refresh: LucideRefreshCw, table: LucideTable2, upload: LucideUpload,
    alignLeft: LucideTextAlignStart, alignCenter: LucideTextAlignCenter, alignRight: LucideTextAlignEnd,
    numberedList: LucideListOrdered, checklist: LucideSquareCheck, quote: LucideQuote, code: LucideCode
  };
  readonly name = input.required<keyof Icon['icons']>();
  readonly size = input(20);
}
