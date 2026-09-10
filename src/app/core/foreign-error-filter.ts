/**
 * Stops errors thrown by OTHER people's code — browser extensions, injected widgets — from
 * filling the console, without ever touching an error this application threw.
 *
 * The case that prompted it: a performance extension running web-vitals throws
 * `Cannot read properties of undefined (reading 'startTime')` on any page with no LCP entry yet,
 * which for a single-page app means on every route change. It is genuinely not our bug — the app
 * ships no web-vitals — but it is indistinguishable from our own output in the console, and real
 * errors get lost in it.
 *
 * WHY THIS IS NARROW ON PURPOSE
 * Swallowing errors is a bad habit: the next real TypeError during startup disappears with them.
 * So this suppresses one specific, provable case — an error whose ORIGIN is not our own code:
 *
 *   - `filename` is empty or `<anonymous>`. Every script this app loads is a real file on our
 *     own origin, so ours always names one. Extensions inject `<script>` elements with no URL,
 *     which is why Chrome labels them `VM123` in a stack trace.
 *   - AND the stack mentions our origin nowhere. An error thrown inside our code from a
 *     `setTimeout` or `requestIdleCallback` callback still carries our chunk URLs in its stack,
 *     so this second condition is what keeps our own async failures visible.
 *
 * Anything failing either test is left completely alone — logged and reported exactly as before.
 *
 * WHAT IT DOES NOT DO
 * It cannot see errors from extension code running in an isolated world; those never reach the
 * page at all, and nothing in a page can suppress them. If a console error survives this filter,
 * that is the reason, and the fix is to disable the extension.
 */

/** One note per session, so the developer knows filtering happened without it becoming noise. */
let noticeShown = false;

/**
 * Exported and pure so the contract can be asserted directly — this decides whether an error is
 * silenced, which is exactly the kind of logic that must not be verified only by eyeballing a
 * console. `origin` is a parameter rather than read from `window` so a test needs no DOM.
 *
 * Known and accepted limit: code running under `eval` or `new Function` has no filename and no
 * stack frame naming the origin, so it reads as foreign. This app uses neither.
 */
export function isForeignError(filename: string | undefined, stack: string | undefined, origin: string): boolean {
  const named = filename !== undefined && filename !== '<anonymous>' && filename.trim() !== '';
  if (named) return false;

  // No filename. Ours would still name its chunks in the stack; an injected script will not.
  return !stack?.includes(origin);
}

function notifyOnce(detail: string): void {
  if (noticeShown) return;
  noticeShown = true;
  console.info(
    `[ta3lom] Suppressed an error from a script outside this application (likely a browser ` +
      `extension): ${detail}. Further ones this session are hidden. This does not affect visitors.`,
  );
}

export function installForeignErrorFilter(): void {
  if (typeof window === 'undefined') return;

  window.addEventListener(
    'error',
    (event: ErrorEvent) => {
      if (!isForeignError(event.filename, event.error?.stack, window.location.origin)) return;
      // preventDefault stops the browser's default "log this uncaught error" behaviour.
      event.preventDefault();
      notifyOnce(event.message);
    },
    // Capture phase: run before anything else can let the default reporting through.
    true,
  );

  window.addEventListener(
    'unhandledrejection',
    (event: PromiseRejectionEvent) => {
      const reason: unknown = event.reason;
      const stack = reason instanceof Error ? reason.stack : undefined;
      // A rejection carries no filename of its own, so the stack is the only evidence there is —
      // and with no stack at all we cannot prove the error is foreign, so we leave it visible.
      if (!stack || stack.includes(window.location.origin)) return;
      event.preventDefault();
      notifyOnce(reason instanceof Error ? reason.message : String(reason));
    },
    true,
  );
}
