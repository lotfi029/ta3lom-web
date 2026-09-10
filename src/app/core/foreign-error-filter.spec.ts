import { describe, expect, it } from 'vitest';
import { isForeignError } from './foreign-error-filter';

/**
 * This predicate decides whether an error is SILENCED, so its contract has to be asserted rather
 * than eyeballed in a console. The failure that matters is not "an extension error slipped
 * through" — it is "one of ours was hidden", which would make a real bug invisible.
 */
const ORIGIN = 'http://localhost:4200';
const ours = (frame: string) => `Error: boom\n    at foo (${ORIGIN}${frame})`;

describe('isForeignError', () => {
  it('treats an injected script with no filename as foreign', () => {
    // How a browser extension's <script> appears: Chrome shows it as VM123, filename is empty.
    expect(isForeignError('', 'TypeError: x\n    at et.reportAllChanges (<anonymous>:2:19429)', ORIGIN)).toBe(true);
  });

  it('treats an explicit <anonymous> filename as foreign', () => {
    expect(isForeignError('<anonymous>', 'at <anonymous>:2:13070', ORIGIN)).toBe(true);
  });

  it('reproduces the reported web-vitals error shape', () => {
    const stack = [
      "TypeError: Cannot read properties of undefined (reading 'startTime')",
      '    at et.reportAllChanges (<anonymous>:2:19429)',
      '    at <anonymous>:2:13070',
      '    at n.timeout (<anonymous>:2:5652)',
    ].join('\n');
    expect(isForeignError(undefined, stack, ORIGIN)).toBe(true);
  });

  it('NEVER hides an error that names one of our files', () => {
    expect(isForeignError(`${ORIGIN}/chunk-ABC123.js`, ours('/chunk-ABC123.js:10:5'), ORIGIN)).toBe(false);
  });

  it('NEVER hides one of our async errors, which have no filename but do name our origin', () => {
    // A throw inside setTimeout/requestIdleCallback in our own code: filename is empty, but the
    // stack still carries our chunk URL. This is the case the second condition exists for.
    expect(isForeignError('', ours('/chunk-ABC123.js:10:5'), ORIGIN)).toBe(false);
  });

  it('NEVER hides an error with a filename, even when the stack is missing', () => {
    expect(isForeignError(`${ORIGIN}/main.js`, undefined, ORIGIN)).toBe(false);
  });

  it('treats a whitespace-only filename as unnamed', () => {
    expect(isForeignError('   ', 'at <anonymous>:1:1', ORIGIN)).toBe(true);
  });

  it('does not hide an extension-shaped error that still touches our code', () => {
    // Defensive: if a foreign script called into ours and our frame is on the stack, we want to
    // see it — that is a genuine interaction bug, not third-party noise.
    const mixed = `TypeError: x\n    at <anonymous>:2:1\n    at handler (${ORIGIN}/chunk-X.js:3:9)`;
    expect(isForeignError('', mixed, ORIGIN)).toBe(false);
  });

  it('is origin-specific, so a different host is not mistaken for ours', () => {
    const otherHost = 'Error: e\n    at f (https://cdn.evil.example/x.js:1:1)';
    expect(isForeignError('', otherHost, ORIGIN)).toBe(true);
  });
});
