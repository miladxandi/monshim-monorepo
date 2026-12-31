/**
 * Single source of truth for the price / duration band used across the API.
 *
 * Why this file exists:
 * the same numbers were previously declared in ten places across eight files in
 * two apps (MIN/MAX_SERVICE_PRICE in the DTOs, the dashboard services drawer,
 * the barber signup steps and the public provider page). Changing a band then
 * required remembering every copy, and one missed copy silently produces the
 * "validation wider than storage" class of bug.
 *
 * This module only projects `packages/contracts/pricing/band.json`.
 * Do not hard-code the numbers here.
 */
import band from '@monshim/contracts/pricing';

export const MIN_SERVICE_PRICE: number = band.servicePrice.min;
export const MAX_SERVICE_PRICE: number = band.servicePrice.max;

export const MIN_DEPOSIT_PRICE: number = band.depositPrice.min;
export const MAX_DEPOSIT_PRICE: number = band.depositPrice.max;

export const MIN_SERVICE_DURATION_MINUTES: number =
  band.serviceDurationMinutes.min;
export const MAX_SERVICE_DURATION_MINUTES: number =
  band.serviceDurationMinutes.max;

/** Storage ceiling: the money columns are DECIMAL(precision, scale). */
export const MONEY_COLUMN_MAX_REPRESENTABLE: number =
  band.storage.maxRepresentable;

export const pricingBand = {
  servicePrice: band.servicePrice,
  depositPrice: band.depositPrice,
  serviceDurationMinutes: band.serviceDurationMinutes,
  storage: band.storage,
} as const;
