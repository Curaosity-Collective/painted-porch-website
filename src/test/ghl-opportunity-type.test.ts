import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { GHL_OPPORTUNITY_TYPE_OPTIONS, INTEREST_TO_OPPORTUNITY_TYPE, opportunityTypes } from '../../supabase/functions/_shared/ghl-opportunity-type';

describe('GHL Opportunity Type (PPS Admin, 2026-12-10)', () => {
  it('maps every contact-form interest to an option GHL holds', () => {
    const form = readFileSync('src/pages/pps/PPSContact.tsx', 'utf8');
    const block = form.slice(form.indexOf('{ value: "assessments"'), form.indexOf('{ value: "general"') + 60);
    const values = [...block.matchAll(/value: "([^"]+)"/g)].map((m) => m[1]);
    expect(values.length).toBe(11);
    for (const v of values) expect(GHL_OPPORTUNITY_TYPE_OPTIONS).toContain(INTEREST_TO_OPPORTUNITY_TYPE[v]);
  });
  it('writes the agreed options, never the retired names', () => {
    expect(opportunityTypes(['blue-door'])).toEqual(['Organizational Appraisal']);
    expect(opportunityTypes(['Clarity Call'])).toEqual(['Decision Clarity Session']);
    expect(opportunityTypes(['organizational-advisory'])).toEqual(['Retained Advisory']);
    expect(opportunityTypes(['self-paced'])).toEqual(['General/Other']);
    expect(opportunityTypes(['speaking', 'workshops'])).toEqual(['Speaking/Workshop']);
    const fn = readFileSync('supabase/functions/submit-ghl-lead/index.ts', 'utf8');
    expect(fn).not.toMatch(/"Blue Door"|"Workshop\/Deep Dive"/);
  });
});
