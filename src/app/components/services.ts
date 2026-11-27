import { ChangeDetectionStrategy, Component } from '@angular/core';
import { NgOptimizedImage } from '@angular/common';
import { Icon } from './icon';
import { BUSINESS, SERVICES, whatsappLink } from '../data/site.data';

@Component({
  selector: 'app-services',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgOptimizedImage, Icon],
  templateUrl: './services.html',
  styleUrl: './services.css',
})
export class Services {
  protected readonly services = SERVICES.map((s) => ({
    ...s,
    link: whatsappLink(`Hola, vi su página web y quisiera tener más información sobre: ${s.title}.`),
  }));
  protected readonly catalogUrl = BUSINESS.catalogUrl;
}
