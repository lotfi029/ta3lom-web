/**
 * Uploads a built site archive to Hostinger and publishes it.
 *
 * Why this exists rather than Hostinger's own Git build: Angular 22 requires Node
 * `^22.22.3 || ^24.15.0 || >=26`, and Hostinger's Node options are 18/20/22/24 where "22" is
 * v22.18.0 and "24" is v24.6.0 — both below the floor. `@angular/cli/bin/ng.js` exits 3 rather
 * than warning, and there is no environment escape hatch, so `npm run build` cannot succeed on
 * that platform today. This repo's output is prerendered static HTML (ADR-002 — "Hostinger,
 * static files, no server process"), so building on the host bought nothing anyway: CI builds on
 * a Node version we control and ships the result.
 *
 * Usage: node scripts/deploy-hostinger.mjs <archive.tar.gz>
 * Requires HOSTINGER_API_TOKEN. HOSTINGER_USERNAME / HOSTINGER_DOMAIN override the defaults.
 */
import { readFileSync, statSync } from 'node:fs';
import { basename } from 'node:path';

const API = 'https://developers.hostinger.com/api/hosting/v1';
const TOKEN = process.env.HOSTINGER_API_TOKEN;
const USERNAME = process.env.HOSTINGER_USERNAME ?? 'u915282432';
const DOMAIN = process.env.HOSTINGER_DOMAIN ?? 'ta3lom.sa';
const SITE_ORIGIN = process.env.SITE_ORIGIN ?? `https://${DOMAIN}`;

const archivePath = process.argv[2];

function fail(message) {
  console.error(`deploy-hostinger: ${message}`);
  process.exit(1);
}

if (!TOKEN) fail('HOSTINGER_API_TOKEN is not set.');
if (!archivePath) fail('usage: node scripts/deploy-hostinger.mjs <archive.tar.gz>');

const authHeaders = { Authorization: `Bearer ${TOKEN}`, Accept: 'application/json' };

/** Every credential this process handles, so no failure path can print one. Populated as the
 *  short-lived upload keys are issued. */
const SECRETS = new Set([TOKEN]);

/**
 * A redacted, truncated view of an error body.
 *
 * The original rule here was to never print a response body at all, because an API error can echo
 * request headers and these requests carry the token. That is the right instinct and the wrong
 * remedy: it also hid the only description of the failure the server ever sends, which made a
 * `HTTP 500` from the deploy endpoint completely undiagnosable. Scrub the known secrets instead,
 * and cap the length so a stray HTML error page cannot flood the log.
 */
function safeBody(text) {
  if (!text) return '(empty body)';
  let out = text;
  for (const secret of SECRETS) {
    if (secret) out = out.split(secret).join('[redacted]');
  }
  // Belt and braces for anything token-shaped the set does not know about.
  out = out
    .replace(/(Bearer\s+)[A-Za-z0-9._\-]+/gi, '$1[redacted]')
    .replace(/("?(?:auth_key|rest_auth_key|token|authorization)"?\s*[:=]\s*"?)[A-Za-z0-9._\-]+/gi, '$1[redacted]')
    .replace(/\s+/g, ' ')
    .trim();
  return out.length > 600 ? `${out.slice(0, 600)}… (truncated)` : out;
}

/**
 * `fetch` that reports a transport-level failure instead of throwing.
 *
 * Everything below retries on a bad HTTP *status*, but a connection that never produces a status
 * at all — `ECONNRESET` mid-upload, a DNS blip, a TLS reset — throws, and a throw walked straight
 * past the retry loops and killed the run. That is exactly how this script failed in CI: the
 * upload target was logged and the process died 220ms later with `[TypeError: fetch failed]
 * { cause: Error: read ECONNRESET }`, three attempts unused. Hostinger's edge resets connections
 * from datacenter ranges readily enough that this has to be an ordinary retryable outcome, not a
 * crash.
 */
async function fetchSafe(url, init, label) {
  try {
    return await fetch(url, init);
  } catch (error) {
    const cause = error?.cause?.code ?? error?.cause?.message ?? error?.message ?? String(error);
    console.error(`deploy-hostinger: ${label} — network error (${cause})`);
    return null;
  }
}

async function hostinger(path, init = {}) {
  const res = await fetchSafe(
    `${API}${path}`,
    {
      ...init,
      headers: { ...authHeaders, 'Content-Type': 'application/json', ...(init.headers ?? {}) },
    },
    `${init.method ?? 'GET'} ${path}`,
  );
  if (!res) fail(`${init.method ?? 'GET'} ${path} — request did not complete.`);
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    console.error(`deploy-hostinger: ${init.method ?? 'GET'} ${path} -> HTTP ${res.status}`);
    console.error(`deploy-hostinger: response: ${safeBody(body)}`);
    fail(`${init.method ?? 'GET'} ${path} -> HTTP ${res.status}`);
  }
  return res.status === 204 ? null : res.json();
}

/**
 * Like hostinger(), but returns { ok, status, body } instead of exiting, so a caller can retry.
 * `status: 0` means the request never completed — see fetchSafe(). Callers must treat it as
 * retryable rather than lumping it in with the 4xx "the request itself is wrong" case.
 */
async function hostingerTry(path, init = {}) {
  const res = await fetchSafe(
    `${API}${path}`,
    {
      ...init,
      headers: { ...authHeaders, 'Content-Type': 'application/json', ...(init.headers ?? {}) },
    },
    `${init.method ?? 'GET'} ${path}`,
  );
  if (!res) return { ok: false, status: 0, body: '(request did not complete)' };
  const text = res.status === 204 ? '' : await res.text().catch(() => '');
  return { ok: res.ok, status: res.status, body: text };
}

const name = basename(archivePath);
const bytes = readFileSync(archivePath);
const size = statSync(archivePath).size;
console.log(`deploy-hostinger: ${name}, ${size} bytes -> ${DOMAIN}`);

// 1. A short-lived upload URL for this account's public_html, with its own credentials.
/**
 * Upload the archive, retrying the WHOLE exchange from a fresh upload URL.
 *
 * Observed on a real run: the create returned 201 and the very next PATCH returned 404, then the
 * identical sequence with a newly issued URL succeeded. These credentials are short-lived and
 * scoped per request, so the only reliable recovery is to start over rather than re-PATCH against
 * a URL the server has already forgotten.
 *
 * Note the PATCH goes to the SAME url the create used, not to the `Location` header the create
 * returns: that Location omits the `/rest` path segment the base URL carries, and following it
 * gets a 403. Verified against both forms.
 */
async function uploadArchive() {
  const attempts = 3;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    // Retryable, not fatal: this sits inside the retry loop precisely because the credentials are
    // short-lived, so a transient failure to mint them should cost one attempt, not the run.
    const issued = await hostingerTry('/files/upload-urls', {
      method: 'POST',
      body: JSON.stringify({ username: USERNAME, domain: DOMAIN }),
    });
    if (!issued.ok) {
      console.error(
        `deploy-hostinger: attempt ${attempt}/${attempts} — upload-urls HTTP ${issued.status}: ${safeBody(issued.body)}`,
      );
      if (attempt < attempts) await new Promise((r) => setTimeout(r, 3000 * attempt));
      continue;
    }
    const upload = JSON.parse(issued.body);
    const { url, auth_key: authKey, rest_auth_key: restKey } = upload.data ?? upload;
    if (!url) fail('upload URL response did not contain a url.');
    SECRETS.add(authKey);
    SECRETS.add(restKey);
    // The upload area's path is what `archive_path` below has to be relative to. Print it once so
    // a mismatch is visible in the log rather than surfacing as an opaque 500 from the deploy call.
    if (attempt === 1) console.log(`deploy-hostinger: upload target -> ${safeBody(url)}`);

    // `override=true` so a re-run replaces the archive rather than erroring on a name in use.
    const tusHeaders = { 'X-Auth': authKey, 'X-Auth-Rest': restKey, 'Tus-Resumable': '1.0.0' };
    const target = `${url}/${encodeURIComponent(name)}?override=true`;

    const created = await fetchSafe(
      target,
      {
        method: 'POST',
        headers: { ...tusHeaders, 'Upload-Length': String(size), 'Upload-Offset': '0' },
      },
      `attempt ${attempt}/${attempts} create`,
    );

    if (created && created.status === 201) {
      const sent = await fetchSafe(
        target,
        {
          method: 'PATCH',
          headers: { ...tusHeaders, 'Content-Type': 'application/offset+octet-stream', 'Upload-Offset': '0' },
          body: bytes,
        },
        `attempt ${attempt}/${attempts} PATCH`,
      );
      if (sent) {
        const offset = Number(sent.headers.get('upload-offset'));
        if (sent.status === 204 && offset === size) return;
        console.error(
          `deploy-hostinger: attempt ${attempt}/${attempts} — PATCH HTTP ${sent.status}, offset ${offset} of ${size}`,
        );
      }
    } else if (created) {
      console.error(`deploy-hostinger: attempt ${attempt}/${attempts} — create HTTP ${created.status}`);
    }

    if (attempt < attempts) await new Promise((r) => setTimeout(r, 3000 * attempt));
  }
  fail(`upload failed after ${attempts} attempts.`);
}

await uploadArchive();
console.log('deploy-hostinger: upload complete');

// 3. Publish. This REPLACES the web root — which is the point, but it is also why the workflow
//    verifies the archive's contents before calling this.
//
//    `archive_path` is documented as "relative path to the archive file from website root
//    directory". A bare filename is correct when the upload URL is rooted at the website root; if
//    it is rooted at the account home instead, the server cannot find the archive and answers 500
//    rather than a 404. HOSTINGER_ARCHIVE_PATH exists to try the alternative (for example
//    `public_html/site.tar.gz`) without editing this file. Change it deliberately, from what the
//    logged upload target and error body say — never by guessing, because a successful deploy
//    replaces the live web root.
const ARCHIVE_PATH = process.env.HOSTINGER_ARCHIVE_PATH ?? name;

/**
 * Publish, retrying only on 5xx.
 *
 * A 4xx means the request itself is wrong and repeating it cannot help. A 5xx is either a
 * transient platform fault (worth a retry) or a server-side failure to process this particular
 * request — the body distinguishes them, which is why it is printed on every failed attempt.
 */
async function publish() {
  const attempts = 3;
  const path = `/accounts/${USERNAME}/websites/${DOMAIN}/deploy`;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    const res = await hostingerTry(path, {
      method: 'POST',
      body: JSON.stringify({ archive_path: ARCHIVE_PATH }),
    });
    if (res.ok) return;

    console.error(
      `deploy-hostinger: attempt ${attempt}/${attempts} — POST ${path} -> HTTP ${res.status}`,
    );
    console.error(`deploy-hostinger: response: ${safeBody(res.body)}`);

    // status 0 is a connection that never completed, which is retryable. Only a real 4xx means
    // the request itself is wrong.
    if (res.status !== 0 && res.status < 500) {
      fail(`deploy rejected with HTTP ${res.status} — retrying cannot help, see the response above.`);
    }
    if (attempt < attempts) await new Promise((r) => setTimeout(r, 5000 * attempt));
  }
  fail(
    `deploy failed after ${attempts} attempts. If the response above says the archive could not be ` +
      `found or read, HOSTINGER_ARCHIVE_PATH is the thing to change; if it names the website's ` +
      `deployment type, disconnect the Git integration on this website in hPanel first.`,
  );
}

console.log(`deploy-hostinger: publishing archive_path=${ARCHIVE_PATH}`);
await publish();
console.log('deploy-hostinger: deploy accepted, waiting for the site to answer');

// 4. Don't report success until the site actually serves. Extraction is asynchronous, so the
//    deploy call returning 200 only means the request was accepted.
const checks = ['/ar/', '/en/'];
for (let attempt = 1; attempt <= 20; attempt++) {
  const results = await Promise.all(
    checks.map((p) =>
      fetch(`${SITE_ORIGIN}${p}`, { redirect: 'follow' })
        .then((r) => r.status)
        .catch(() => 0),
    ),
  );
  if (results.every((s) => s === 200)) {
    console.log(`deploy-hostinger: live — ${checks.map((p, i) => `${p} ${results[i]}`).join(', ')}`);
    process.exit(0);
  }
  console.log(`deploy-hostinger: attempt ${attempt}/20 — ${checks.map((p, i) => `${p} ${results[i]}`).join(', ')}`);
  await new Promise((r) => setTimeout(r, 6000));
}

fail('deployed, but the site did not return 200 for both locales within ~2 minutes.');
