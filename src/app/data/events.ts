/** Curso o taller (GET /api/events y /api/admin/events). Fecha y horas en hora de Chile. */
export interface CourseEvent {
  id: number;
  title: string;
  description: string;
  /** YYYY-MM-DD */
  date: string;
  /** HH:MM */
  startTime: string;
  /** HH:MM o null */
  endTime: string | null;
  location: string;
  /** Valor por cupo en CLP. */
  price: number;
  /** Texto opcional junto al valor (ej. "materiales incluidos"). */
  priceNote: string;
  capacity: number;
  seatsLeft: number;
  image: string | null;
  /** Ya empezó o se realizó: se muestra sin inscripción. */
  past?: boolean;
  /** Solo en la intranet. */
  active?: boolean;
  seatsTaken?: number;
  seatsConfirmed?: number;
}

/** Datos que la intranet envía al crear o editar un curso. */
export type CourseEventInput = Pick<
  CourseEvent,
  'title' | 'description' | 'date' | 'startTime' | 'endTime' | 'location' | 'price' | 'priceNote' | 'capacity' | 'image'
> & { active: boolean };

/** Inscripción a un curso (pedido con cupos), vista en la intranet. */
export interface Enrollment {
  number: string;
  createdAt: string;
  status: 'pending' | 'approved' | 'in_process';
  name: string;
  email: string;
  phone: string;
  notes: string;
  seats: number;
  total: number;
  provider: string;
}

/** Máximo de cupos en una misma compra (igual que en el servidor). */
export const MAX_SEATS_PER_ORDER = 10;

const longDate = new Intl.DateTimeFormat('es-CL', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const shortDate = new Intl.DateTimeFormat('es-CL', { day: 'numeric', month: 'short', timeZone: 'UTC' });

/** "2026-12-20" -> "sábado, 20 de diciembre de 2026" (la fecha ya está en hora de Chile). */
export function formatEventDate(date: string, style: 'long' | 'short' = 'long'): string {
  const d = new Date(`${date}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return date;
  const text = (style === 'long' ? longDate : shortDate).format(d);
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "18:00 a 20:00 h" o "18:00 h". */
export function formatEventTime(e: Pick<CourseEvent, 'startTime' | 'endTime'>): string {
  return e.endTime ? `${e.startTime} a ${e.endTime} h` : `${e.startTime} h`;
}
