import { ChangeDetectionStrategy, Component } from '@angular/core';
import { SiteHeader } from '../components/site-header';
import { Hero } from '../components/hero';
import { Services } from '../components/services';
import { Offers } from '../components/offers';
import { Packs } from '../components/packs';
import { Shop } from '../components/shop';
import { Courses } from '../components/courses';
import { CartDrawer } from '../components/cart-drawer';
import { PackAromas } from '../components/pack-aromas';
import { PaymentResult } from '../components/payment-result';
import { Testimonials } from '../components/testimonials';
import { Contact } from '../components/contact';
import { NewsPopup } from '../components/news-popup';
import { SiteFooter } from '../components/site-footer';
import { WhatsappFloat } from '../components/whatsapp-float';

/** Landing pública de Amando Esencias (ruta /, prerenderizada). */
@Component({
  selector: 'app-home-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SiteHeader, Hero, Services, Shop, Offers, Packs, Courses, Testimonials, Contact, SiteFooter, WhatsappFloat, CartDrawer, PackAromas, PaymentResult, NewsPopup],
  templateUrl: './home-page.html',
})
export class HomePage {}
