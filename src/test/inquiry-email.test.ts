import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { INQUIRY_RESPONSE_HOURS, inquiryReceiptData, queueInquiryReceipt, salesInboxFor, SALES_INBOX } from '../../supabase/functions/_shared/inquiry-email';

describe('inquiry receipts', () => {
  it('sets a 24–48 business-hour response window', () => {
    expect(INQUIRY_RESPONSE_HOURS).toEqual({ min: 24, max: 48 });
  });
  it('keeps all submitted press details in the requester receipt', async () => {
    const input = { firstName: 'Marcus', lastName: 'Aurelius', email: 'reader@example.com', phone: '5551234567', organization: 'Publication', inquiryType: 'Interview', message: 'Our interview request\nWith a deadline', consent: true };
    const invoke = vi.fn().mockResolvedValue({ data: { success: true, queued: true }, error: null });
    expect(await queueInquiryReceipt({ functions: { invoke } }, 'test-key', input, 'press-event')).toBe('queued');
    expect(invoke).toHaveBeenCalledWith('send-transactional-email', {
      headers: { Authorization: 'Bearer test-key' },
      body: { templateName: 'contact-confirmation', recipientEmail: 'reader@example.com', idempotencyKey: 'inquiry-receipt-press-event', templateData: inquiryReceiptData(input), replyTo: 'shift@onthepaintedporch.com' },
    });
    expect(inquiryReceiptData(input)).toMatchObject({ firstName: 'Marcus', lastName: 'Aurelius', email: 'reader@example.com', phone: '5551234567', inquiryType: 'Interview', message: 'Our interview request\nWith a deadline', company: 'Publication', consent: 'I agree to be contacted about this inquiry.' });
  });
  it('keeps contact scope, interests, budget, date and newsletter choice', () => {
    const details = { company: 'Organization', inquiryFor: ['Company'], interests: ['Speaking'], budgetAuthority: 'Yes', budgetRange: '$5,000-$7,999', timeline: 'Specific Date', specificDate: '2026-12-01', newsletter: false };
    expect(inquiryReceiptData(details)).toMatchObject(details);
  });
  it.each(['suppressed', 'failed'])('does not lose a saved inquiry when email is %s', async (status) => {
    const invoke = vi.fn().mockResolvedValue(status === 'suppressed' ? { data: { success: false, reason: 'email_suppressed' }, error: null } : { data: null, error: new Error('Queue unavailable') });
    expect(await queueInquiryReceipt({ functions: { invoke } }, 'test-key', { email: 'reader@example.com' }, 'event')).toBe(status);
  });
});

// PPS-DEC-0006 (amended 2026-12-09; mixed choices to shift@, PPS Admin 2026-12-10).
describe('inquiry routing to the sales inboxes', () => {
  it('sends speaking-only inquiries to speaking@', () => {
    expect(salesInboxFor(['speaking'])).toBe('speaking@onthepaintedporch.com');
  });
  it.each([[['blue-door']], [['general']], [['speaking', 'workshops']], [[]], [undefined]])('sends %j to shift@', (interests) => {
    expect(salesInboxFor(interests as string[] | undefined)).toBe('shift@onthepaintedporch.com');
  });
  it('lets a reply to the receipt reach the matching sales inbox', async () => {
    const invoke = vi.fn().mockResolvedValue({ data: { success: true, queued: true }, error: null });
    await queueInquiryReceipt({ functions: { invoke } }, 'k', { email: 'reader@example.com' }, 'e', SALES_INBOX.speaking);
    expect(invoke.mock.calls[0][1].body.replyTo).toBe('speaking@onthepaintedporch.com');
  });
  it('never notifies team@ from the contact form, and routes by interest', () => {
    const src = readFileSync('supabase/functions/submit-ghl-lead/index.ts', 'utf8');
    expect(src).not.toContain('team@onthepaintedporch.com');
    expect(src).toContain('recipientEmail: salesInbox');
  });
  it('the notification template defaults to shift@, and only a server caller can switch it to speaking@', () => {
    expect(readFileSync('supabase/functions/_shared/transactional-email-templates/contact-notification.tsx', 'utf8')).toContain("to: 'shift@onthepaintedporch.com'");
    const src = readFileSync('supabase/functions/send-transactional-email/index.ts', 'utf8');
    expect(src).toContain('template.to && privileged && ALLOWED_REPLY_TO.has(requestedSalesInbox)');
  });
  it('replies to press receipts reach speaking@', () => {
    expect(readFileSync('supabase/functions/submit-press-inquiry/index.ts', 'utf8')).toContain('SALES_INBOX.speaking');
  });
  it('honours a per-send reply address only for server callers and only for the sales inboxes', () => {
    const src = readFileSync('supabase/functions/send-transactional-email/index.ts', 'utf8');
    expect(src).toContain('privileged && requestedReplyTo && ALLOWED_REPLY_TO.has(requestedReplyTo)');
    expect(src).toContain("reply_to: replyTo ?? template.replyTo ?? 'support@onthepaintedporch.com'");
  });
});
