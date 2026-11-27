import { ChangeDetectionStrategy, Component } from '@angular/core';
import { Icon } from './icon';
import { BUSINESS, TESTIMONIALS } from '../data/site.data';

@Component({
  selector: 'app-testimonials',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  templateUrl: './testimonials.html',
  styleUrl: './testimonials.css',
})
export class Testimonials {
  protected readonly items = TESTIMONIALS;
  protected readonly b = BUSINESS;
}
