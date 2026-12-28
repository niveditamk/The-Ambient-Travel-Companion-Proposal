import { describe, it, expect, beforeEach } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';

describe('Scenario Structure Tests', () => {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const scenariosDir = path.resolve(__dirname, '../../scenarios');
  let scenarioFiles: string[];

  beforeEach(() => {
    scenarioFiles = fs.readdirSync(scenariosDir).filter(f => f.endsWith('.json'));
  });

  it('should load all scenario files', () => {
    expect(scenarioFiles.length).toBeGreaterThan(0);
  });

  it('each scenario file should be valid JSON', () => {
    for (const file of scenarioFiles) {
      const filePath = path.join(scenariosDir, file);
      const content = fs.readFileSync(filePath, 'utf8');
      const scenario = JSON.parse(content);
      expect(scenario).toHaveProperty('name');
      expect(scenario).toHaveProperty('tripId');
      expect(scenario).toHaveProperty('expectedOutcome');
    }
  });

  it('scenario A - minor delay', () => {
    const scenario = JSON.parse(
      fs.readFileSync(path.join(scenariosDir, 'scenario-a-minor-delay.json'), 'utf8')
    );
    expect(scenario.name).toContain('Minor flight delay');
    expect(scenario.tripId).toBeDefined();
    expect(scenario.expectedOutcome.policy).toBeDefined();
  });

  it('scenario B - major delay', () => {
    const scenario = JSON.parse(
      fs.readFileSync(path.join(scenariosDir, 'scenario-b-major-delay.json'), 'utf8')
    );
    expect(scenario.name).toContain('Major delay');
    expect(scenario.expectedOutcome.policy).toBe('CRITICAL');
  });

  it('scenario C - on-time flight', () => {
    const scenario = JSON.parse(
      fs.readFileSync(path.join(scenariosDir, 'scenario-c-on-time.json'), 'utf8')
    );
    expect(scenario.name).toContain('On-time flight');
    expect(scenario.expectedOutcome.policy).toBe('NORMAL');
  });

  it('scenario D - flight cancellation', () => {
    const scenario = JSON.parse(
      fs.readFileSync(path.join(scenariosDir, 'scenario-d-cancellation.json'), 'utf8')
    );
    expect(scenario.name).toContain('Flight cancellation');
    expect(scenario.expectedOutcome.policy).toBe('CONNECTION');
  });

  it('scenario E - missed connection', () => {
    const scenario = JSON.parse(
      fs.readFileSync(path.join(scenariosDir, 'scenario-e-missed-connection.json'), 'utf8')
    );
    expect(scenario.name).toContain('Missed connecting flight');
    expect(scenario.expectedOutcome.policy).toBe('CONNECTION');
  });

  it('scenario F - late hotel arrival', () => {
    const scenario = JSON.parse(
      fs.readFileSync(path.join(scenariosDir, 'scenario-f-late-hotel.json'), 'utf8')
    );
    expect(scenario.name).toContain('Late hotel arrival');
    expect(scenario.expectedOutcome.policy).toBe('WARNING');
  });
});