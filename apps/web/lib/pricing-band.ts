/**
 * Single source of truth for the price / duration band used in the frontend.
 *
 * The numbers live in `packages/contracts/pricing/band.json` — the same file the
 * API imports. They must not be re-declared here or in any component: the
 * service price band was previously duplicated in the services drawer, both
 * barber signup steps and the public provider page, which lets the client and
 * the server disagree about what is a legal price.
 */
import band from '@monshim/contracts/pricing';

export const MIN_SERVICE_PRICE: number = band.servicePrice.min;
export const MAX_SERVICE_PRICE: number = band.servicePrice.max;

export const MIN_DEPOSIT_PRICE: number = band.depositPrice.min;
export const MAX_DEPOSIT_PRICE: number = band.depositPrice.max;

export const MAX_SERVICE_DURATION_MINUTES: number =
  band.serviceDurationMinutes.max;
