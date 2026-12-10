import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { isDuplicatePhoneError, phoneHeldNote } from '../../supabase/functions/_shared/contact-submission';

// PPS Admin, 2026-12-10: "It should never wholly reject a submittal".
describe('the contact form never wholly rejects an inquiry', () => {
  const ghlDuplicate = '{"statusCode":400,"message":"This location does not allow duplicated contacts.","meta":{"contactName":"X","contactId":"abc","matchingField":"phone"}}';
  it('recognises GHL refusing a phone that is on another contact', () => {
    expect(isDuplicatePhoneError(400, ghlDuplicate)).toBe(true);
    expect(isDuplicatePhoneError(400, ghlDuplicate.replace('"phone"', '"email"'))).toBe(false);
    expect(isDuplicatePhoneError(500, ghlDuplicate)).toBe(false);
    expect(phoneHeldNote('555-0100')).toContain('Phone given: 555-0100');
  });
  const fn = readFileSync('supabase/functions/submit-ghl-lead/index.ts', 'utf8');
  it('retries the contact without the phone, on both create and update', () => {
    expect(fn.match(/isDuplicatePhoneError\(/g)?.length).toBe(2);
    expect(fn).toMatch(/phoneHeld \? phoneHeldNote\(payload\.phoneHeld\)/);
  });
  it('still sends the sales notice, flagged, when GHL fails', () => {
    expect(fn).toMatch(/catch \(ghlErr\) \{\s*ghlFailed = true;/);
    expect(fn).toContain('NOT SAVED IN GHL: add this lead to GHL by hand.');
  });
});

describe('reply-to addresses (PPS Admin, 2026-12-10)', () => {
  const dir = 'supabase/functions/_shared/transactional-email-templates/';
  it('defaults to shift@; refunds and policy updates use support@', () => {
    expect(readFileSync('supabase/functions/send-transactional-email/index.ts', 'utf8')).toContain("template.replyTo ?? 'shift@onthepaintedporch.com'");
    for (const f of ['refund-request-confirmation.tsx', 'refund-request-processed.tsx', 'policy-update-notification.tsx'])
      expect(readFileSync(dir + f, 'utf8')).toContain("replyTo: 'support@onthepaintedporch.com'");
    for (const f of ['burnout-access.tsx', 'kick-the-habit-replay.tsx'])
      expect(readFileSync(dir + f, 'utf8')).not.toContain('support@');
  });
  it('Terms send refund requests to support@', () => {
    expect(readFileSync('src/pages/pps/TermsAndConditions.tsx', 'utf8')).toMatch(/Refund requests may be submitted to <PolicyLink email=\{REFUND_EMAIL\} \/>/);
  });
});
