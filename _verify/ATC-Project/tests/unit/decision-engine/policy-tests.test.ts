import { describe, it, expect } from 'vitest';
import { DecisionEngine } from '../../../ATC-Backend/packages/decision-engine';

describe('Decision Engine Policy Tests', () => {
  const engine = new DecisionEngine();

  describe('NORMAL Policy', () => {
    it('should select NORMAL when P(arrive) > 0.85 AND weight < 0.5', () => {
      const result = engine.evaluate({
        pArrive: 0.9,
        meetingWeight: 0.3,
        delayMinutes: 20,
        meetingImportance: 'LOW',
        pMakeNextLeg: 0.9,
      });
      // NORMAL: P(arrive) > 0.85 AND weight < 0.5
      expect(result.policy).toBe('NORMAL');
    });

    it('should not select NORMAL when weight >= 0.5', () => {
      const result = engine.evaluate({
        pArrive: 0.9,
        meetingWeight: 0.5,
        delayMinutes: 20,
        meetingImportance: 'LOW',
        pMakeNextLeg: 0.9,
      });
      // weight 0.5 is not < 0.5
      expect(result.policy).not.toBe('NORMAL');
    });
  });

  describe('WARNING Policy', () => {
    it('should select WARNING when 0.60 <= P(arrive) <= 0.85 AND weight > 0.5', () => {
      const result = engine.evaluate({
        pArrive: 0.7,
        meetingWeight: 0.6,
        delayMinutes: 30,
        meetingImportance: 'HIGH',
        pMakeNextLeg: 0.7,
      });
      // WARNING: 0.60 <= P(arrive) <= 0.85 AND weight > 0.5
      expect(result.policy).toBe('WARNING');
    });
  });

  describe('CRITICAL Policy', () => {
    it('should select CRITICAL when P(arrive) < 0.60', () => {
      const result = engine.evaluate({
        pArrive: 0.5,
        meetingWeight: 0.3,
        delayMinutes: 20,
        meetingImportance: 'LOW',
        pMakeNextLeg: 0.7,
      });
      // CRITICAL: P(arrive) < 0.60
      expect(result.policy).toBe('CRITICAL');
    });

    it('should select CRITICAL when delay > 90min AND weight > 0.7', () => {
      const result = engine.evaluate({
        pArrive: 0.8,
        meetingWeight: 0.8,
        delayMinutes: 95,
        meetingImportance: 'HIGH',
        pMakeNextLeg: 0.7,
      });
      // CRITICAL: delay > 90min AND weight > 0.7
      expect(result.policy).toBe('CRITICAL');
    });
  });

  describe('CONNECTION Policy', () => {
    it('should select CONNECTION when P(make_next_leg) < 0.30', () => {
      const result = engine.evaluate({
        pArrive: 0.9,
        meetingWeight: 0.3,
        delayMinutes: 10,
        meetingImportance: 'LOW',
        pMakeNextLeg: 0.2,
      });
      // CONNECTION: P(make_next_leg) < 0.30
      expect(result.policy).toBe('CONNECTION');
    });

    it('should not select CONNECTION when P(make_next_leg) >= 0.30', () => {
      const result = engine.evaluate({
        pArrive: 0.9,
        meetingWeight: 0.3,
        delayMinutes: 10,
        meetingImportance: 'LOW',
        pMakeNextLeg: 0.5,
      });
      expect(result.policy).not.toBe('CONNECTION');
    });
  });

  describe('Policy Precedence', () => {
    it('should prioritize CONNECTION over other policies', () => {
      // CONNECTION has highest precedence
      const result = engine.evaluate({
        pArrive: 0.95,
        meetingWeight: 0.1,
        delayMinutes: 10,
        meetingImportance: 'LOW',
        pMakeNextLeg: 0.1,
      });
      // Even though NORMAL conditions are met (pArrive > 0.85, weight < 0.5),
      // CONNECTION should take precedence due to highest priority
      expect(result.policy).toBe('CONNECTION');
    });
  });
});