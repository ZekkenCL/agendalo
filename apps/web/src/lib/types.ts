export type Role = "CLIENT" | "OWNER";
export type BookingStatus = "PENDING" | "CONFIRMED" | "CANCELLED";

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
}

export interface Service {
  id: string;
  name: string;
  durationMin: number;
  priceClp: number;
}

export interface BusinessHour {
  weekday: number;
  openMin: number;
  closeMin: number;
}

export interface Business {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  address: string | null;
  services?: Service[];
  hours?: BusinessHour[];
}

export interface Booking {
  id: string;
  serviceId: string;
  startsAt: string;
  endsAt: string;
  status: BookingStatus;
  service: Pick<Service, "name" | "durationMin" | "priceClp">;
  business?: Pick<Business, "name" | "slug" | "address">;
  client?: { name: string; email: string };
}
