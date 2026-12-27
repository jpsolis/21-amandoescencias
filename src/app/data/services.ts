import type { IconName } from './site.data';

/** Tarjeta de "Productos y servicios" (GET /api/services y /api/admin/services). */
export interface ServiceItem {
  id: number;
  title: string;
  description: string;
  /** Texto libre: "Desde $9.990", "Consulta fechas"… */
  price: string;
  image: string | null;
  /** Se muestra cuando no hay imagen. */
  icon: IconName;
  /** Solo en la intranet. */
  active?: boolean;
}

/** Datos que la intranet envía al crear o editar un servicio. */
export type ServiceInput = Omit<ServiceItem, 'id' | 'active'> & { active: boolean };

/** Íconos que se pueden elegir (los mismos de SERVICE_ICONS en hosting/api/lib/services.php). */
export const SERVICE_ICONS: { name: IconName; label: string }[] = [
  { name: 'leaf', label: 'Hoja' },
  { name: 'flask', label: 'Matraz' },
  { name: 'shirt', label: 'Polera' },
  { name: 'package', label: 'Caja' },
  { name: 'truck', label: 'Camión' },
  { name: 'users', label: 'Personas' },
  { name: 'calendar', label: 'Calendario' },
  { name: 'home', label: 'Casa' },
];
