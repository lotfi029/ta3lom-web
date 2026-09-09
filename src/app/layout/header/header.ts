import { Component, HostListener, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { I18nService } from '../../core/i18n';
import { Button } from '../../shared/ui/button/button';
import { LangSwitch } from '../lang-switch/lang-switch';
import { Nav } from '../nav/nav';
import { NavGroup, buildNavGroups } from '../nav-data';

@Component({
  selector: 'ta-header',
  imports: [RouterLink, Nav, LangSwitch, Button],
  templateUrl: './header.html',
  styleUrl: './header.css',
})
export class Header {
  private readonly i18n = inject(I18nService);

  protected readonly scrolled = signal(false);
  protected readonly mobileOpen = signal(false);

  protected readonly groups: NavGroup[] = buildNavGroups(this.i18n);
  protected readonly siteName = this.i18n.pick('تعلم', 'ta3lom');
  protected readonly siteSubtitle = this.i18n.pick('جمعية التعلم الإلكتروني', 'E-Learning Association');
  protected readonly donateLabel = this.i18n.pick('تبرع الآن', 'Donate');
  protected readonly menuLabel = this.i18n.pick('القائمة', 'Menu');
  protected readonly logoAlt = this.i18n.pick('شعار جمعية التعلم الإلكتروني', 'E-Learning Association logo');

  @HostListener('window:scroll')
  protected onScroll(): void {
    this.scrolled.set(window.scrollY > 8);
  }

  protected toggleMobile(): void {
    this.mobileOpen.update((open) => !open);
  }

  protected closeMobile(): void {
    this.mobileOpen.set(false);
  }
}
