import { ChangeDetectionStrategy, Component } from '@angular/core';
import { SiteHeader } from './components/site-header';
import { Hero } from './components/hero';
import { Services } from './components/services';
import { Offers } from './components/offers';
import { Testimonials } from './components/testimonials';
import { Contact } from './components/contact';
import { SiteFooter } from './components/site-footer';
import { WhatsappFloat } from './components/whatsapp-float';

@Component({
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SiteHeader, Hero, Services, Offers, Testimonials, Contact, SiteFooter, WhatsappFloat],
  templateUrl: './app.html',
})
export class App {}
