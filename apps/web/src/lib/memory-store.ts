/**
 * In-memory fallback store (dev/demo ONLY).
 *
 * Used when DATABASE_URL is unset — i.e. on this machine and on any
 * fresh checkout without a Neon project. It serves the exact same
 * 12-drink dataset (from src/data/flavours.ts) and keeps orders,
 * reservations, newsletter signups and contact messages in shared
 * (globalThis-backed) Maps that RESET ON RESTART. This is not production behaviour and
 * must never be mistaken for it: data does not survive a restart, is
 * not shared between server instances, and has no durability at all.
 *
 * Every caller goes through src/lib/store.ts, which picks this store
 * or Prisma based on hasDatabase(). resetMemoryStore() exists for
 * tests only.
 */
import { ALL_DRINKS } from "@/data/flavours";
import type {
  AdminCounts,
  ContactDTO,
  CustomerDTO,
  DrinkDTO,
  NewsletterDTO,
  OrderDTO,
  OrderStatus,
  OtpChallengeDTO,
  ReservationDTO,
  ReservationStatus,
  ReviewAggregate,
  ReviewDTO,
} from "./types";
import { ORDER_STATUSES } from "./types";

export function createId(): string {
  return crypto.randomUUID();
}

function drinkToDTO(drink: (typeof ALL_DRINKS)[number], sort: number): DrinkDTO {
  return {
    id: drink.id,
    brand: drink.brand,
    slug: drink.slug,
    nameFa: drink.nameFa,
    nameEn: drink.nameEn,
    priceToman: drink.priceToman,
    caffeineMg: drink.caffeineMg,
    notesFa: [...drink.notesFa],
    notesEn: [...drink.notesEn],
    image: drink.image,
    sort,
  };
}

/** The seed drinks, in the same order as the DB seed. */
export function memoryDrinks(): DrinkDTO[] {
  return ALL_DRINKS.map((drink, index) => drinkToDTO(drink, index));
}

/**
 * State lives on `globalThis` (the same pattern as the Prisma singleton
 * in db.ts): Next.js bundles route handlers and React Server Components
 * separately, so plain module-level Maps would give each bundle its own
 * copy — an order created through the API would be invisible to a page
 * reading the store directly (this broke the payment result pages,
 * which verify the order server-side). One shared state object keeps
 * every bundle on the same store.
 */
interface MemoryState {
  orders: Map<string, OrderDTO>;
  idempotencyKeys: Map<string, string>;
  reservations: Map<string, ReservationDTO>;
  subscribers: Map<string, NewsletterDTO>;
  contacts: ContactDTO[];
  customers: Map<string, CustomerDTO>;
  customersByPhone: Map<string, string>;
  otpChallenges: OtpChallengeDTO[];
  /** Keyed `${drinkId}:${customerId}` — one review per customer per drink. */
  reviews: Map<string, ReviewDTO>;
}

const globalForMemoryStore = globalThis as unknown as { elaMemoryState?: MemoryState };
globalForMemoryStore.elaMemoryState ??= {
  orders: new Map<string, OrderDTO>(),
  idempotencyKeys: new Map<string, string>(),
  reservations: new Map<string, ReservationDTO>(),
  subscribers: new Map<string, NewsletterDTO>(),
  contacts: [],
  customers: new Map<string, CustomerDTO>(),
  customersByPhone: new Map<string, string>(),
  otpChallenges: [],
  reviews: new Map<string, ReviewDTO>(),
};
const state = globalForMemoryStore.elaMemoryState;
const { orders, idempotencyKeys, reservations, subscribers, contacts } = state;
const { customers, customersByPhone, otpChallenges, reviews } = state;

/** Test-only: wipe all in-memory state. */
export function resetMemoryStore(): void {
  orders.clear();
  idempotencyKeys.clear();
  reservations.clear();
  subscribers.clear();
  contacts.length = 0;
  customers.clear();
  customersByPhone.clear();
  otpChallenges.length = 0;
  reviews.clear();
}

export const memoryStore = {
  getDrinks: (): DrinkDTO[] => memoryDrinks(),

  getDrink: (id: string): DrinkDTO | null => memoryDrinks().find((d) => d.id === id) ?? null,

  createOrder: (order: OrderDTO, idempotencyKey?: string): OrderDTO => {
    orders.set(order.id, order);
    if (idempotencyKey) idempotencyKeys.set(idempotencyKey, order.id);
    return order;
  },

  getOrderByIdempotencyKey: (key: string): OrderDTO | null => {
    const id = idempotencyKeys.get(key);
    return id ? (orders.get(id) ?? null) : null;
  },

  getOrder: (id: string): OrderDTO | null => orders.get(id) ?? null,

  /** The payment callback resolves the order from its authority. */
  getOrderByAuthority: (authority: string): OrderDTO | null => {
    for (const order of orders.values()) {
      if (order.paymentAuthority === authority) return order;
    }
    return null;
  },

  updateOrderStatus: (id: string, status: OrderStatus): OrderDTO | null => {
    const order = orders.get(id);
    if (!order) return null;
    const updated: OrderDTO = { ...order, status, updatedAt: new Date().toISOString() };
    orders.set(id, updated);
    return updated;
  },

  updateOrderPayment: (
    id: string,
    payment: OrderDTO["payment"],
    authority: string | null,
  ): OrderDTO | null => {
    const order = orders.get(id);
    if (!order) return null;
    const updated: OrderDTO = {
      ...order,
      payment,
      paymentAuthority: authority,
      updatedAt: new Date().toISOString(),
    };
    orders.set(id, updated);
    return updated;
  },

  createReservation: (reservation: ReservationDTO): ReservationDTO => {
    reservations.set(reservation.id, reservation);
    return reservation;
  },

  getReservation: (id: string): ReservationDTO | null => reservations.get(id) ?? null,

  subscribeNewsletter: (email: string, locale: string): { created: boolean } => {
    if (subscribers.has(email)) return { created: false };
    subscribers.set(email, { email, locale, createdAt: new Date().toISOString() });
    return { created: true };
  },

  subscriberCount: (): number => subscribers.size,

  /** Test-only: how many contact messages were stored. */
  contactCount: (): number => contacts.length,

  createContact: (contact: ContactDTO): ContactDTO => {
    contacts.push(contact);
    return contact;
  },

  // --- Admin reads (Phase 2): newest first, capped. ---

  listOrders: (limit: number): OrderDTO[] =>
    [...orders.values()]
      .reverse()
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit),

  listReservations: (limit: number): ReservationDTO[] =>
    [...reservations.values()]
      .reverse()
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit),

  listContactMessages: (limit: number): ContactDTO[] => [...contacts].reverse().slice(0, limit),

  listSubscribers: (limit: number): NewsletterDTO[] =>
    [...subscribers.values()]
      .reverse()
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit),

  updateReservationStatus: (id: string, status: ReservationStatus): ReservationDTO | null => {
    const reservation = reservations.get(id);
    if (!reservation) return null;
    const updated: ReservationDTO = { ...reservation, status };
    reservations.set(id, updated);
    return updated;
  },

  // --- Customer accounts, OTP and reviews (Phase 3). ---

  upsertCustomerByPhone: (phone: string): CustomerDTO => {
    const existingId = customersByPhone.get(phone);
    if (existingId) {
      const existing = customers.get(existingId);
      if (existing) return existing;
    }
    const now = new Date().toISOString();
    const customer: CustomerDTO = {
      id: createId(),
      phone,
      name: null,
      createdAt: now,
      updatedAt: now,
    };
    customers.set(customer.id, customer);
    customersByPhone.set(phone, customer.id);
    return customer;
  },

  getCustomerById: (id: string): CustomerDTO | null => customers.get(id) ?? null,

  getCustomerByPhone: (phone: string): CustomerDTO | null => {
    const id = customersByPhone.get(phone);
    return id ? (customers.get(id) ?? null) : null;
  },

  updateCustomerName: (id: string, name: string): CustomerDTO | null => {
    const customer = customers.get(id);
    if (!customer) return null;
    const updated: CustomerDTO = { ...customer, name, updatedAt: new Date().toISOString() };
    customers.set(id, updated);
    return updated;
  },

  createOtpChallenge: (challenge: OtpChallengeDTO): OtpChallengeDTO => {
    otpChallenges.push(challenge);
    return challenge;
  },

  /** The newest challenge for the phone that has not yet expired. */
  getLatestOtpChallenge: (phone: string): OtpChallengeDTO | null => {
    const now = Date.now();
    for (let i = otpChallenges.length - 1; i >= 0; i--) {
      const challenge = otpChallenges[i];
      if (challenge && challenge.phone === phone && Date.parse(challenge.expiresAt) > now) {
        return challenge;
      }
    }
    return null;
  },

  bumpOtpAttempts: (id: string): OtpChallengeDTO | null => {
    const challenge = otpChallenges.find((c) => c.id === id);
    if (!challenge) return null;
    challenge.attempts += 1;
    return challenge;
  },

  deleteOtpChallenges: (phone: string): void => {
    for (let i = otpChallenges.length - 1; i >= 0; i--) {
      if (otpChallenges[i]?.phone === phone) otpChallenges.splice(i, 1);
    }
  },

  listOrdersByCustomer: (customerId: string, limit: number): OrderDTO[] =>
    [...orders.values()]
      .filter((order) => order.customerId === customerId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit),

  createOrUpdateReview: (input: {
    drinkId: string;
    customerId: string;
    rating: number;
    body: string | null;
  }): ReviewDTO => {
    const key = `${input.drinkId}:${input.customerId}`;
    const now = new Date().toISOString();
    const customer = customers.get(input.customerId);
    const existing = reviews.get(key);
    const review: ReviewDTO = existing
      ? { ...existing, rating: input.rating, body: input.body, updatedAt: now }
      : {
          id: createId(),
          drinkId: input.drinkId,
          customerId: input.customerId,
          customerName: customer?.name ?? null,
          rating: input.rating,
          body: input.body,
          createdAt: now,
          updatedAt: now,
        };
    // Keep the denormalised display name fresh on edits too.
    review.customerName = customer?.name ?? null;
    reviews.set(key, review);
    return review;
  },

  getCustomerReview: (customerId: string, drinkId: string): ReviewDTO | null => {
    const review = reviews.get(`${drinkId}:${customerId}`);
    if (!review) return null;
    return { ...review, customerName: customers.get(customerId)?.name ?? null };
  },

  listReviewsByDrink: (drinkId: string, limit: number): ReviewDTO[] =>
    [...reviews.values()]
      .filter((review) => review.drinkId === drinkId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit)
      .map((review) => ({
        ...review,
        customerName: customers.get(review.customerId)?.name ?? null,
      })),

  reviewAggregate: (drinkId: string): ReviewAggregate => {
    let sum = 0;
    let count = 0;
    for (const review of reviews.values()) {
      if (review.drinkId !== drinkId) continue;
      sum += review.rating;
      count += 1;
    }
    return { average: count === 0 ? 0 : sum / count, count };
  },

  customerHasPurchasedDrink: (customerId: string, drinkId: string): boolean => {
    for (const order of orders.values()) {
      if (order.customerId !== customerId || order.payment !== "PAID") continue;
      if (order.items.some((item) => item.drinkId === drinkId)) return true;
    }
    return false;
  },

  adminCounts: (): AdminCounts => {
    const ordersByStatus = Object.fromEntries(
      ORDER_STATUSES.map((status) => [status, 0]),
    ) as Record<OrderStatus, number>;
    for (const order of orders.values()) ordersByStatus[order.status] += 1;
    let pendingReservations = 0;
    for (const reservation of reservations.values()) {
      if (reservation.status === "PENDING") pendingReservations += 1;
    }
    return {
      ordersByStatus,
      pendingReservations,
      messages: contacts.length,
      subscribers: subscribers.size,
    };
  },
};
