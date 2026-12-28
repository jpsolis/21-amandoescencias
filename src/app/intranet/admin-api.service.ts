import { Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import type { AromaGroup, Catalog, Product } from '../data/catalog';
import type { CourseEvent, CourseEventInput, Enrollment } from '../data/events';
import type { HeroData } from '../data/hero';
import type { NewsAdmin, NewsInput } from '../data/news';
import type { OrderList, OrderTab, ShopOrder } from '../data/orders';
import type { PackListAdmin, PackShowcaseAdmin } from '../data/packs';
import type { ServiceInput, ServiceItem } from '../data/services';

/** Error con el mensaje que devuelve el servidor (listo para mostrar al usuario). */
export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

/** Cliente de la API de la intranet (/api/admin/*). La sesión viaja en una cookie HttpOnly. */
@Injectable({ providedIn: 'root' })
export class AdminApi {
  private readonly router = inject(Router);
  readonly user = signal<string | null>(null);

  async session(): Promise<boolean> {
    try {
      const res = await fetch('/api/admin/session', { credentials: 'same-origin' });
      if (!res.ok) {
        this.user.set(null);
        return false;
      }
      this.user.set(((await res.json()) as { user: string }).user);
      return true;
    } catch {
      this.user.set(null);
      return false;
    }
  }

  async login(username: string, password: string): Promise<void> {
    const data = await this.request<{ user: string }>('POST', '/login', { username, password }, { redirectOn401: false });
    this.user.set(data.user);
  }

  async logout(): Promise<void> {
    await this.request('POST', '/logout', {}, { redirectOn401: false }).catch(() => undefined);
    this.user.set(null);
    await this.router.navigateByUrl('/intranet/login');
  }

  /** Cambia la contraseña; esta sesión sigue abierta y las demás se cierran. */
  async changePassword(current: string, password: string): Promise<void> {
    await this.request('PUT', '/password', { current, password });
  }

  getCatalog(): Promise<Catalog> {
    return this.request<Catalog>('GET', '/catalog');
  }

  saveProduct(product: Product, isNew: boolean): Promise<Product> {
    return isNew
      ? this.request<Product>('POST', '/products', product)
      : this.request<Product>('PUT', `/products/${encodeURIComponent(product.id)}`, product);
  }

  deleteProduct(id: string): Promise<void> {
    return this.request('DELETE', `/products/${encodeURIComponent(id)}`);
  }

  saveAromas(groups: AromaGroup[]): Promise<{ aromaGroups: AromaGroup[] }> {
    return this.request('PUT', '/aromas', groups);
  }

  // ------------------------------------------------------------ cursos

  async getEvents(): Promise<CourseEvent[]> {
    return (await this.request<{ events: CourseEvent[] }>('GET', '/events')).events;
  }

  /** Crea (id null) o actualiza un curso. */
  saveEvent(event: CourseEventInput, id: number | null): Promise<CourseEvent> {
    return id === null ? this.request<CourseEvent>('POST', '/events', event) : this.request<CourseEvent>('PUT', `/events/${id}`, event);
  }

  deleteEvent(id: number): Promise<void> {
    return this.request('DELETE', `/events/${id}`);
  }

  async getEnrollments(id: number): Promise<Enrollment[]> {
    return (await this.request<{ enrollments: Enrollment[] }>('GET', `/events/${id}/enrollments`)).enrollments;
  }

  // ------------------------------------------------------------ pedidos

  getOrders(tab: OrderTab, query: string, offset: number): Promise<OrderList> {
    return this.request<OrderList>('GET', `/orders?${new URLSearchParams({ tab, q: query, offset: String(offset) })}`);
  }

  setDispatched(id: string, dispatched: boolean): Promise<ShopOrder> {
    return this.request<ShopOrder>('PUT', `/orders/${id}/despacho`, { dispatched });
  }

  // ------------------------------------------------------------ packs (sección Packs)

  getPacks(): Promise<PackListAdmin> {
    return this.request<PackListAdmin>('GET', '/packs');
  }

  /** Crea el pack si no tiene id; si no, lo guarda. */
  savePack(data: PackShowcaseAdmin): Promise<PackShowcaseAdmin> {
    return data.id === null
      ? this.request<PackShowcaseAdmin>('POST', '/packs', data)
      : this.request<PackShowcaseAdmin>('PUT', `/packs/${data.id}`, data);
  }

  async deletePack(id: number): Promise<void> {
    await this.request<unknown>('DELETE', `/packs/${id}`);
  }

  async reorderPacks(ids: number[]): Promise<PackShowcaseAdmin[]> {
    return (await this.request<{ packs: PackShowcaseAdmin[] }>('PUT', '/packs/orden', { ids })).packs;
  }

  // ------------------------------------------------------------ servicios

  async getServices(): Promise<ServiceItem[]> {
    return (await this.request<{ services: ServiceItem[] }>('GET', '/services')).services;
  }

  /** Crea (id null) o actualiza un servicio. */
  saveService(data: ServiceInput, id: number | null): Promise<ServiceItem> {
    return id === null ? this.request<ServiceItem>('POST', '/services', data) : this.request<ServiceItem>('PUT', `/services/${id}`, data);
  }

  async deleteService(id: number): Promise<void> {
    await this.request<unknown>('DELETE', `/services/${id}`);
  }

  async reorderServices(ids: number[]): Promise<ServiceItem[]> {
    return (await this.request<{ services: ServiceItem[] }>('PUT', '/services/orden', { ids })).services;
  }

  // ------------------------------------------------------------ novedades

  async getNews(): Promise<NewsAdmin[]> {
    return (await this.request<{ news: NewsAdmin[] }>('GET', '/news')).news;
  }

  /** Crea (id null) o actualiza una novedad. */
  saveNews(data: NewsInput, id: number | null): Promise<NewsAdmin> {
    return id === null ? this.request<NewsAdmin>('POST', '/news', data) : this.request<NewsAdmin>('PUT', `/news/${id}`, data);
  }

  async deleteNews(id: number): Promise<void> {
    await this.request<unknown>('DELETE', `/news/${id}`);
  }

  async reorderNews(ids: number[]): Promise<NewsAdmin[]> {
    return (await this.request<{ news: NewsAdmin[] }>('PUT', '/news/orden', { ids })).news;
  }

  // ------------------------------------------------------------ portada

  /** Portada guardada; null si se usa la original. */
  async getHero(): Promise<HeroData | null> {
    return (await this.request<{ hero: HeroData | null }>('GET', '/hero')).hero;
  }

  async saveHero(data: HeroData): Promise<HeroData> {
    return (await this.request<{ hero: HeroData }>('PUT', '/hero', data)).hero;
  }

  // ------------------------------------------------------------ manual de usuario

  /** PDF del manual (solo con sesión). */
  async getManual(): Promise<ArrayBuffer> {
    return (await this.send('GET', '/manual')).arrayBuffer();
  }

  // ------------------------------------------------------------ imágenes

  async uploadImage(file: Blob): Promise<string> {
    const data = await this.request<{ url: string }>('POST', '/images', file);
    return data.url;
  }

  deleteImage(url: string): Promise<void> {
    return this.request('DELETE', `/images?url=${encodeURIComponent(url)}`);
  }

  private async request<T = unknown>(
    method: string,
    path: string,
    body?: unknown,
    opts: { redirectOn401?: boolean } = {},
  ): Promise<T> {
    return (await (await this.send(method, path, body, opts)).json().catch(() => ({}))) as T;
  }

  /** Envía la petición; si el servidor responde con error, lanza ApiError con su mensaje. */
  private async send(
    method: string,
    path: string,
    body?: unknown,
    opts: { redirectOn401?: boolean } = {},
  ): Promise<Response> {
    const isBlob = body instanceof Blob;
    let res: Response;
    try {
      res = await fetch('/api/admin' + path, {
        method,
        credentials: 'same-origin',
        headers: {
          'X-Amando-Admin': '1',
          ...(body === undefined ? {} : { 'Content-Type': isBlob ? (body as Blob).type : 'application/json' }),
        },
        body: body === undefined ? undefined : isBlob ? (body as Blob) : JSON.stringify(body),
      });
    } catch {
      throw new ApiError('Sin conexión. Revisa tu internet e intenta nuevamente.', 0);
    }
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (res.status === 401 && opts.redirectOn401 !== false) {
        this.user.set(null);
        void this.router.navigate(['/intranet/login'], { queryParams: { next: this.router.url } });
      }
      throw new ApiError(data.error ?? 'Ocurrió un error inesperado.', res.status);
    }
    return res;
  }
}
