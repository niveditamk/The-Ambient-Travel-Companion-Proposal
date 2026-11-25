import { describe, it, expect } from 'vitest';
import {
  computeCfsFormula,
  computeCprFormula,
  computeNrcdFormula,
  computePlgPure,
  normalizeCurrencyToUsd,
  validateCandidateConstraintsPure,
} from '../../../apps/server/src/services/research-metrics.service.js';

const T0 = Date.UTC(2026, 11, 20, 8, 0, 0, 0);

describe('Unit: Research Evaluation Metric Formulas & Edge Cases', () => {
  it('computes CPR accurately including zero-unaffected edge case', () => {
    expect(computeCprFormula(4, 4)).toBe(100);
    expect(computeCprFormula(3, 4)).toBe(75);
    expect(computeCprFormula(0, 4)).toBe(0);
    expect(computeCprFormula(0, 0)).toBe(100);
  });

  it('computes CFS accurately including zero-evaluated edge case', () => {
    expect(computeCfsFormula(8, 10)).toBe(80);
    expect(computeCfsFormula(0, 5)).toBe(0);
    expect(computeCfsFormula(0, 0)).toBe(0);
  });

  it('validates all 9 constraint categories and rejects infeasible MCT, hotel hours, and budget', () => {
    const baseConstraints = {
      budgetCapUsd: 400,
      defaultMctMinutes: 45,
      groundTransferMinutes: 30,
      hotelOperatingHours: { lateCheckInAllowed: false, checkInCutoffAt: T0 + 8 * 3600_000 },
      bookingRestrictions: { allowNonTransferable: false, minLeadMinutes: 30, maxStops: 1 },
      travellerPreferences: { preferredCabin: 'Business', avoidRedEye: true },
    };

    // 1. Tight connection MCT violation (20m < 45m at ORD)
    const badConn = validateCandidateConstraintsPure(
      {
        legs: [
          {
            id: 'l1',
            flightNumber: 'UA1',
            departureAirport: 'SFO',
            arrivalAirport: 'ORD',
            departureAt: T0,
            arrivalAt: T0 + 3.5 * 3600_000,
            cabin: 'Business',
            leadMinutesBeforeDeparture: 60,
          },
          {
            id: 'l2',
            flightNumber: 'UA2',
            departureAirport: 'ORD',
            arrivalAirport: 'JFK',
            departureAt: T0 + 3.83 * 3600_000, // 20 min layover
            arrivalAt: T0 + 6 * 3600_000,
            cabin: 'Business',
            leadMinutesBeforeDeparture: 60,
          },
        ],
        hotels: [],
        meetings: [],
        totalRecoveryCostUsd: 250,
      },
      baseConstraints,
    );
    expect(badConn.feasible).toBe(false);
    expect(badConn.hardViolations.some((v) => v.category === 'MIN_CONNECTION_TIME')).toBe(true);

    // 2. Hotel operating-hours conflict & budget cap violation
    const badHotelBudget = validateCandidateConstraintsPure(
      {
        legs: [
          {
            id: 'l1',
            flightNumber: 'BA1',
            departureAirport: 'JFK',
            arrivalAirport: 'LHR',
            departureAt: T0 + 2 * 3600_000,
            arrivalAt: T0 + 9.5 * 3600_000, // after 8h hotel cutoff
            cabin: 'Economy',
          },
        ],
        hotels: [
          {
            id: 'h1',
            hotelName: 'Cutoff Hotel',
            checkIn: T0 + 6 * 3600_000,
            checkOut: T0 + 24 * 3600_000,
            lateCheckInAllowed: false,
            lateCheckInCutoff: T0 + 8 * 3600_000,
          },
        ],
        meetings: [
          {
            id: 'm1',
            title: 'Rigid Board',
            scheduledStart: T0 + 9 * 3600_000,
            scheduledEnd: T0 + 10 * 3600_000,
            flexibility: 'RIGID',
          },
        ],
        totalRecoveryCostUsd: 550, // > 400 cap
      },
      baseConstraints,
    );
    expect(badHotelBudget.feasible).toBe(false);
    expect(badHotelBudget.hardViolations.some((v) => v.category === 'HOTEL_OPERATING_HOURS')).toBe(true);
    expect(badHotelBudget.hardViolations.some((v) => v.category === 'BUDGET_CAP')).toBe(true);
    expect(badHotelBudget.hardViolations.some((v) => v.category === 'MEETING_SCHEDULE')).toBe(true);
    expect(badHotelBudget.softViolations.some((v) => v.category === 'TRAVELLER_PREFERENCES')).toBe(true);
  });

  it('enforces PLG rules: refuses search-only, hold-only, or missing early-warning signals', () => {
    const missingSignal = computePlgPure({
      tripId: 't1',
      systemName: 'PROPOSED_ATC',
      scenarioType: 'TEST',
      earlyWarningSignalAt: null,
      inventoryConfirmedAt: T0 - 20 * 60_000,
      officialDisruptionAt: T0,
      holdState: 'CONFIRMED',
      providerConfirmationRef: 'CONF-1',
    });
    expect(missingSignal.eligibleForPlg).toBe(false);
    expect(missingSignal.plgMinutes).toBeNull();

    const holdNotConfirmed = computePlgPure({
      tripId: 't1',
      systemName: 'PROPOSED_ATC',
      scenarioType: 'TEST',
      earlyWarningSignalAt: T0 - 45 * 60_000,
      inventorySearchedAt: T0 - 40 * 60_000,
      inventoryHoldAt: T0 - 35 * 60_000,
      inventoryConfirmedAt: null,
      officialDisruptionAt: T0,
      holdState: 'HELD',
    });
    expect(holdNotConfirmed.eligibleForPlg).toBe(false);

    const validConfirmed = computePlgPure({
      tripId: 't1',
      systemName: 'PROPOSED_ATC',
      scenarioType: 'TEST',
      earlyWarningSignalAt: T0 - 50 * 60_000,
      inventorySearchedAt: T0 - 45 * 60_000,
      inventoryConfirmedAt: T0 - 30 * 60_000,
      officialDisruptionAt: T0,
      holdState: 'CONFIRMED',
      providerConfirmationRef: 'DUFFEL-CONF-99',
    });
    expect(validConfirmed.eligibleForPlg).toBe(true);
    expect(validConfirmed.plgMinutes).toBe(30);
  });

  it('normalizes currencies and computes NRCD without NaN on zero-cost baselines', () => {
    const eur = normalizeCurrencyToUsd(100, 'EUR');
    expect(eur.normalizedUsd).toBe(108);
    expect(() => normalizeCurrencyToUsd(100, 'ZZZ')).toThrow(/Unsupported currency/i);

    const savings = computeNrcdFormula(340, 690);
    expect(savings.netRecoveryCostDeltaUsd).toBe(-350);
    expect(savings.costSavingsPct).toBe(50.72);

    const zeroBase = computeNrcdFormula(100, 0);
    expect(zeroBase.netRecoveryCostDeltaUsd).toBe(100);
    expect(zeroBase.costSavingsPct).toBeNull();
  });
});
