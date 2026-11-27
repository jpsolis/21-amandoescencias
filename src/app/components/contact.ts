import { ChangeDetectionStrategy, Component } from '@angular/core';
import { Icon } from './icon';
import { BUSINESS, HOURS, whatsappLink } from '../data/site.data';

@Component({
  selector: 'app-contact',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  templateUrl: './contact.html',
  styleUrl: './contact.css',
})
export class Contact {
  protected readonly b = BUSINESS;
  protected readonly hours = HOURS;
  protected readonly waLink = whatsappLink();
}
