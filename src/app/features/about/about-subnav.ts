import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { I18nService } from '../../core/i18n';

@Component({
  selector: 'ta-about-subnav',
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './about-subnav.html',
  styleUrl: './about-subnav.css',
})
export class AboutSubnav {
  private readonly i18n = inject(I18nService);

  protected readonly links = [
    { path: '/about/identity', label: this.i18n.pick('الهوية والرسالة', 'Identity & mission') },
    { path: '/about/leadership', label: this.i18n.pick('الهيكل الإداري', 'Administrative structure') },
    { path: '/about/governance', label: this.i18n.pick('الحوكمة والسياسات', 'Governance & policies') },
    { path: '/about/reports', label: this.i18n.pick('التقارير المالية', 'Financial reports') },
    { path: '/about/assembly', label: this.i18n.pick('الجمعية العمومية', 'General assembly') },
    { path: '/about/beneficiaries', label: this.i18n.pick('المستفيدون', 'Beneficiaries') },
    { path: '/about/websites', label: this.i18n.pick('المواقع المرتبطة', 'Linked websites') },
    { path: '/about/licensing', label: this.i18n.pick('التراخيص', 'Licences') },
  ];
}
