import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { I18nService } from '../../core/i18n';

/**
 * The prototype gives every get-involved page the same sub-nav band the about pages have
 * (its `involve()` render, ta3lom-prototype.html:1202). Deliberately a copy of
 * `about/section-subnav` in shape rather than a shared generic component: the two differ only in
 * their link list, and a "configurable subnav" abstraction over two callers would be more code
 * than it saves. If a third section ever needs one, that is the moment to extract it.
 *
 * خدمات الموظفين is absent — that page was removed.
 */
@Component({
  selector: 'ta-get-involved-subnav',
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './get-involved-subnav.html',
  styleUrl: '../about/section-subnav.css',
})
export class GetInvolvedSubnav {
  private readonly i18n = inject(I18nService);

  protected readonly links = [
    { path: '/get-involved/volunteer', label: this.i18n.pick('التطوع', 'Volunteer') },
    { path: '/get-involved/membership', label: this.i18n.pick('عضوية الجمعية', 'Association membership') },
  ];
}
