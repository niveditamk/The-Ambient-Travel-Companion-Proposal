import { describe, it, expect } from 'vitest';
import {
  timeArithmeticVerifier,
  riskBoundsVerifier,
  impactScoreVerifier,
  connectionConsistencyVerifier,
  flightRebookingVerifier,
  rideOperationsVerifier,
  hotelOperationsVerifier,
  postArrivalStateVerifier,
  endToEndWorkflowVerifier,
} from '../../../ATC-Backend/packages/verifiers';

describe('All Remaining Independent Verifiers (3-6, 10-14)', () => {
  it('3. timeArithmeticVerifier enforces delay & probability ranges', () => {
    expect(timeArithmeticVerifier.verify('delayMinutes', 90, { min: 0, max: 360 }).valid).toBe(true);
    expect(timeArithmeticVerifier.verify('pArriveByDeadline', 1.2, { min: 0, max: 1 }).valid).toBe(false);
  });

  it('4. riskBoundsVerifier validates risk multiplier [1.0, 2.0]', () => {
    expect(
      riskBoundsVerifier.verify({
        delayMultiplier: 1.45,
        riskFactors: [{ severity: 0.7 }],
        pArrive: 0.65,
        pMakeNextLeg: 0.8,
      }).valid
    ).toBe(true);
    expect(
      riskBoundsVerifier.verify({
        delayMultiplier: 2.4,
        riskFactors: [{ severity: 0.7 }],
        pArrive: 0.65,
        pMakeNextLeg: 0.8,
      }).valid
    ).toBe(false);
  });

  it('5. impactScoreVerifier enforces weight in [0, 1]', () => {
    expect(
      impactScoreVerifier.verify({
        meetingWeight: 0.85,
        attendeeImpactMultipliers: [0.6, 0.9],
        cancellationFlexibility: 'RIGID',
      }).valid
    ).toBe(true);
    expect(
      impactScoreVerifier.verify({
        meetingWeight: 1.5,
        attendeeImpactMultipliers: [0.6],
        cancellationFlexibility: 'RIGID',
      }).valid
    ).toBe(false);
  });

  it('6. connectionConsistencyVerifier checks min connection & buffer', () => {
    expect(
      connectionConsistencyVerifier.verify({
        pMakeNextLeg: 0.42,
        minConnectionTime: 45,
        actualTransferTime: 50,
        requiredBuffer: 25,
        riskMultiplier: 1.2,
      }).valid
    ).toBe(true);
    expect(
      connectionConsistencyVerifier.verify({
        pMakeNextLeg: -0.1,
        minConnectionTime: 45,
        actualTransferTime: 50,
        requiredBuffer: 25,
        riskMultiplier: 1.2,
      }).valid
    ).toBe(false);
  });

  it('10. flightRebookingVerifier rejects past departure times', () => {
    expect(
      flightRebookingVerifier.verify(
        {
          originalFlightId: 'fl-1',
          newFlightNumber: 'DL402',
          newDeparture: '2026-12-20T12:00:00Z',
          newArrival: '2026-12-20T20:00:00Z',
          passengerId: 'p-1',
        },
        '2026-12-20T09:00:00Z',
        []
      ).valid
    ).toBe(true);
    expect(
      flightRebookingVerifier.verify(
        {
          originalFlightId: 'fl-1',
          newFlightNumber: 'DL402',
          newDeparture: '2026-12-20T07:00:00Z',
          newArrival: '2026-12-20T15:00:00Z',
          passengerId: 'p-1',
        },
        '2026-12-20T09:00:00Z',
        []
      ).valid
    ).toBe(false);
  });

  it('11. rideOperationsVerifier verifies ETA and fare bounds', () => {
    expect(
      rideOperationsVerifier.verify(
        {
          rideId: 'r-1',
          requestedAt: '2026-12-20T08:50:00Z',
          eta: 10,
          fare: 65,
          pickupLocation: 'JFK T4',
          dropoffLocation: 'Manhattan HQ',
        },
        '2026-12-20T09:00:00Z',
        { min: 20, max: 150 }
      ).valid
    ).toBe(true);
  });

  it('12. hotelOperationsVerifier verifies check-in/out ordering', () => {
    expect(
      hotelOperationsVerifier.verify(
        {
          confirmationNumber: 'HTL-9988',
          checkIn: '2026-12-20T15:00:00Z',
          checkOut: '2026-12-22T11:00:00Z',
          status: 'CONFIRMED',
        },
        '2026-12-20T10:00:00Z'
      ).valid
    ).toBe(true);
    expect(
      hotelOperationsVerifier.verify(
        {
          confirmationNumber: 'HTL-9988',
          checkIn: '2026-12-22T15:00:00Z',
          checkOut: '2026-12-20T11:00:00Z',
          status: 'CONFIRMED',
        },
        '2026-12-20T10:00:00Z'
      ).valid
    ).toBe(false);
  });

  it('13. postArrivalStateVerifier verifies complete post-arrival recalculation', () => {
    expect(
      postArrivalStateVerifier.verify(
        {
          flightLandedAt: '2026-12-20T14:00:00Z',
          meetingsRecalculated: true,
          hotelCheckedOut: true,
          transportationCompleted: true,
          downstreamRecalculated: true,
        },
        '2026-12-20T15:00:00Z'
      ).valid
    ).toBe(true);
  });

  it('14. endToEndWorkflowVerifier ensures all 7 workflow stages completed', () => {
    expect(
      endToEndWorkflowVerifier.verify({
        disruptionDetected: true,
        agentsExecuted: true,
        decisionMade: true,
        recoveryPlanned: true,
        recoveryApproved: true,
        recoveryExecuted: true,
        arrivalVerified: true,
      }).valid
    ).toBe(true);
    expect(
      endToEndWorkflowVerifier.verify({
        disruptionDetected: true,
        agentsExecuted: true,
        decisionMade: true,
        recoveryPlanned: true,
        recoveryApproved: false,
        recoveryExecuted: false,
        arrivalVerified: false,
      }).valid
    ).toBe(false);
  });
});
