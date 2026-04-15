import 'dotenv/config';
import express from 'express';

const app = express();
app.use(express.json());

// ── In-memory store for device auth sessions ──────────────
const deviceSessions = new Map();

// ── Helpers ───────────────────────────────────────────────
const decodeJWT = (token) => {
    try {
        const [header, payload] = token.split('.');
        return {
            header:  JSON.parse(Buffer.from(header,  'base64url').toString()),
            payload: JSON.parse(Buffer.from(payload, 'base64url').toString()),
        };
    } catch { return null; }
};

const prettyJSON = (obj) =>
    JSON.stringify(obj, null, 2)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"([^"]+)":/g, '<span class="json-key">"$1"</span>:')
        .replace(/: "([^"]+)"/g, ': <span class="json-str">"$1"</span>')
        .replace(/: (\d+)/g, ': <span class="json-num">$1</span>')
        .replace(/: (true|false)/g, ': <span class="json-bool">$1</span>');

// ── Styles ────────────────────────────────────────────────
const styles = `
    :root[data-theme="dark"] {
        --bg: #0f172a; --surface: #1e293b; --surface2: #263348;
        --text: #e2e8f0; --text-muted: #94a3b8; --border: #334155;
        --toggle-bg: #334155; --shadow: rgba(0,0,0,0.3);
        --code-bg: #0d1117; --code-text: #e6edf3;
    }
    :root[data-theme="light"] {
        --bg: #f1f5f9; --surface: #ffffff; --surface2: #f8fafc;
        --text: #0f172a; --text-muted: #64748b; --border: #e2e8f0;
        --toggle-bg: #e2e8f0; --shadow: rgba(0,0,0,0.08);
        --code-bg: #161b22; --code-text: #e6edf3;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: var(--bg); color: var(--text); min-height: 100vh; transition: background 0.3s, color 0.3s; }

    .top-bar { display: flex; align-items: center; justify-content: space-between; padding: 1rem 2rem; border-bottom: 1px solid var(--border); position: sticky; top: 0; background: var(--bg); z-index: 100; }
    .back-link { text-decoration: none; color: var(--text-muted); font-size: 0.9rem; display: flex; align-items: center; gap: 0.4rem; }
    .back-link:hover { color: var(--text); }
    .top-center { font-size: 1rem; font-weight: 700; }
    .theme-toggle { background: var(--toggle-bg); border: none; border-radius: 999px; padding: 0.35rem 0.9rem; cursor: pointer; font-size: 0.82rem; font-weight: 600; color: var(--text); transition: opacity 0.2s; }
    .theme-toggle:hover { opacity: 0.8; }

    .page { max-width: 900px; margin: 0 auto; padding: 2rem; }

    .explain-card { background: var(--surface); border: 1px solid var(--border); border-radius: 12px; padding: 2rem; margin-bottom: 2rem; box-shadow: 0 2px 12px var(--shadow); }
    .explain-card h1 { font-size: 1.6rem; font-weight: 700; margin-bottom: 0.5rem; }
    .explain-card p { color: var(--text-muted); line-height: 1.75; margin-bottom: 1rem; }
    .explain-card h3 { font-size: 1rem; font-weight: 700; margin: 1.5rem 0 0.75rem; }
    .tag { display: inline-block; font-size: 0.72rem; padding: 0.2rem 0.6rem; border-radius: 999px; font-weight: 600; background: rgba(217,119,6,0.2); color: #fbbf24; margin-bottom: 1rem; margin-right: 0.4rem; }
    .tag-note { display: inline-block; font-size: 0.72rem; padding: 0.2rem 0.6rem; border-radius: 999px; font-weight: 600; background: rgba(79,70,229,0.2); color: #818cf8; margin-bottom: 1rem; }

    .diff-table { width: 100%; border-collapse: collapse; font-size: 0.83rem; margin-top: 0.75rem; }
    .diff-table th { text-align: left; padding: 0.5rem 0.75rem; color: var(--text-muted); font-weight: 600; border-bottom: 1px solid var(--border); font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.05em; }
    .diff-table td { padding: 0.6rem 0.75rem; border-bottom: 1px solid var(--border); vertical-align: top; }
    .diff-table tr:last-child td { border-bottom: none; }
    .diff-old { color: #f87171; font-family: monospace; font-size: 0.82rem; }
    .diff-new { color: #fbbf24; font-family: monospace; font-size: 0.82rem; }
    .diff-label { color: var(--text-muted); font-size: 0.82rem; }

    .diagram { background: var(--code-bg); border: 1px solid var(--border); border-radius: 8px; padding: 1.5rem; font-family: monospace; font-size: 0.82rem; color: var(--code-text); line-height: 1.9; overflow-x: auto; margin-top: 1rem; }
    .actor { color: #f8cc61; font-weight: 700; }
    .note  { color: #94a3b8; }
    .highlight { color: #fbbf24; font-weight: 700; }

    .steps-title { font-size: 1.1rem; font-weight: 700; margin-bottom: 1.25rem; }
    .step-card { background: var(--surface); border: 1px solid var(--border); border-radius: 12px; margin-bottom: 1.25rem; overflow: hidden; box-shadow: 0 2px 8px var(--shadow); }
    .step-header { display: flex; align-items: center; gap: 1rem; padding: 1rem 1.5rem; border-bottom: 1px solid var(--border); background: var(--surface2); }
    .step-number { width: 28px; height: 28px; border-radius: 50%; background: #D97706; color: white; font-size: 0.8rem; font-weight: 700; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
    .step-number.done { background: #059669; }
    .step-number.waiting { background: #334155; }
    .step-number.polling { background: #D97706; animation: pulse 1.5s infinite; }
    @keyframes pulse { 0%,100% { opacity:1; } 50% { opacity:0.4; } }
    .step-title { font-weight: 700; font-size: 0.95rem; }
    .step-subtitle { font-size: 0.8rem; color: var(--text-muted); margin-top: 0.1rem; }
    .step-body { padding: 1.25rem 1.5rem; }
    .step-body p { color: var(--text-muted); font-size: 0.88rem; line-height: 1.65; margin-bottom: 0.75rem; }

    /* Device code display */
    .user-code-box { background: var(--code-bg); border: 2px solid #D97706; border-radius: 12px; padding: 2rem; text-align: center; margin: 1.25rem 0; }
    .user-code-label { font-size: 0.75rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.1em; color: #fbbf24; margin-bottom: 0.75rem; }
    .user-code { font-family: monospace; font-size: 2.5rem; font-weight: 700; letter-spacing: 0.3em; color: #f8fafc; margin-bottom: 0.75rem; }
    .user-code-url { font-size: 0.9rem; color: #94a3b8; }
    .user-code-url a { color: #fbbf24; text-decoration: none; font-weight: 700; }
    .user-code-url a:hover { text-decoration: underline; }
    .expires-badge { display: inline-block; margin-top: 0.75rem; font-size: 0.78rem; background: rgba(217,119,6,0.15); color: #fbbf24; border: 1px solid rgba(217,119,6,0.3); border-radius: 999px; padding: 0.2rem 0.75rem; }

    /* Polling box */
    .polling-box { background: rgba(217,119,6,0.08); border: 1px solid rgba(217,119,6,0.3); border-radius: 10px; padding: 1.25rem; margin: 1rem 0; }
    .polling-box-title { font-size: 0.78rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: #fbbf24; margin-bottom: 0.5rem; }
    .polling-status { font-family: monospace; font-size: 0.85rem; color: var(--text-muted); }
    .polling-status.waiting { color: #fbbf24; }
    .polling-status.success { color: #34d399; }
    .polling-status.error   { color: #f87171; }

    .url-box { background: var(--code-bg); border: 1px solid var(--border); border-radius: 8px; padding: 1.25rem; font-family: monospace; font-size: 0.82rem; line-height: 1.9; overflow-x: auto; margin: 1rem 0; }
    .url-method { color: #7ee787; font-weight: 700; }
    .url-base { color: #e6edf3; }
    .url-path { color: #79c0ff; }
    .url-param-key { color: #f8cc61; }
    .url-param-val { color: #a5d6ff; }
    .url-punct { color: #94a3b8; }

    .req-box { background: var(--code-bg); border: 1px solid #1d4ed8; border-radius: 8px; padding: 1.25rem; font-family: monospace; font-size: 0.82rem; line-height: 1.9; overflow-x: auto; margin: 1rem 0; }
    .res-box { background: var(--code-bg); border: 1px solid #059669; border-radius: 8px; padding: 1.25rem; font-family: monospace; font-size: 0.82rem; line-height: 1.9; overflow-x: auto; margin: 1rem 0; }
    .box-label { font-size: 0.7rem; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; margin-bottom: 0.6rem; }
    .req-box .box-label { color: #60a5fa; }
    .res-box .box-label { color: #34d399; }

    .json-key { color: #79c0ff; }
    .json-str { color: #a5d6ff; }
    .json-num { color: #f8cc61; }
    .json-bool { color: #ff7b72; }

    /* Token cards */
    .token-card { background: var(--surface2); border: 1px solid var(--border); border-radius: 10px; margin-bottom: 1.25rem; overflow: hidden; }
    .token-card-header { display: flex; align-items: center; justify-content: space-between; padding: 0.75rem 1.25rem; border-bottom: 1px solid var(--border); }
    .token-card-name { font-family: monospace; font-weight: 700; font-size: 0.9rem; }
    .token-card-name.at { color: #7ee787; }
    .token-card-name.it { color: #79c0ff; }
    .token-card-name.rt { color: #c084fc; }
    .token-card-name.plain { color: #f8cc61; }
    .token-card-actions { display: flex; gap: 0.5rem; }
    .token-card-body { padding: 1rem 1.25rem; }
    .token-raw { font-family: monospace; font-size: 0.78rem; color: #475569; letter-spacing: 2px; word-break: break-all; line-height: 1.6; }
    .token-raw.revealed { color: #a5d6ff; letter-spacing: 0; }
    .token-meta-row { display: flex; gap: 0.5rem; align-items: center; font-size: 0.82rem; margin-bottom: 0.5rem; }
    .token-meta-label { color: var(--text-muted); min-width: 90px; }
    .token-meta-val { font-family: monospace; color: var(--text); }

    .jwt-section { margin-top: 1rem; border-top: 1px solid var(--border); padding-top: 1rem; }
    .jwt-section-title { font-size: 0.78rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; margin-bottom: 0.75rem; color: var(--text-muted); }
    .jwt-parts-table { width: 100%; border-collapse: collapse; font-family: monospace; font-size: 0.8rem; }
    .jwt-parts-table th { text-align: left; padding: 0.5rem 0.75rem; font-size: 0.7rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; border-bottom: 1px solid var(--border); }
    .jwt-parts-table td { padding: 0.75rem; vertical-align: top; border-bottom: 1px solid var(--border); }
    .jwt-parts-table tr:last-child td { border-bottom: none; }
    .jwt-part-name { font-weight: 700; font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.06em; margin-bottom: 0.3rem; }
    .jwt-header-col  .jwt-part-name { color: #f8cc61; }
    .jwt-payload-col .jwt-part-name { color: #79c0ff; }
    .jwt-sig-col     .jwt-part-name { color: #7ee787; }
    .jwt-header-col  { background: rgba(248,204,97,0.05); border-left: 3px solid rgba(248,204,97,0.4) !important; }
    .jwt-payload-col { background: rgba(121,192,255,0.05); border-left: 3px solid rgba(121,192,255,0.4) !important; }
    .jwt-sig-col     { background: rgba(126,231,135,0.05); border-left: 3px solid rgba(126,231,135,0.4) !important; }
    .jwt-desc { font-size: 0.75rem; color: var(--text-muted); font-family: sans-serif; margin-bottom: 0.5rem; }

    .param-table { width: 100%; border-collapse: collapse; font-size: 0.83rem; margin-top: 0.75rem; }
    .param-table th { text-align: left; padding: 0.5rem 0.75rem; color: var(--text-muted); font-weight: 600; border-bottom: 1px solid var(--border); font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.05em; }
    .param-table td { padding: 0.55rem 0.75rem; border-bottom: 1px solid var(--border); vertical-align: top; }
    .param-table tr:last-child td { border-bottom: none; }
    .param-name { font-family: monospace; color: #79c0ff; font-weight: 600; white-space: nowrap; }
    .param-value { font-family: monospace; color: #a5d6ff; word-break: break-all; }
    .param-desc { color: var(--text-muted); font-size: 0.82rem; }
    .badge-req { display: inline-block; font-size: 0.62rem; padding: 0.1rem 0.35rem; border-radius: 4px; background: rgba(220,38,38,0.15); color: #f87171; font-weight: 700; margin-left: 0.3rem; }

    .state-ok  { display: inline-block; background: rgba(5,150,105,0.15); color: #34d399; border-radius: 4px; padding: 0.15rem 0.5rem; font-size: 0.78rem; font-weight: 700; }

    .btn { display: inline-block; padding: 0.6rem 1.4rem; border-radius: 8px; font-size: 0.88rem; font-weight: 700; cursor: pointer; text-decoration: none; border: none; transition: opacity 0.2s, transform 0.1s; }
    .btn:hover { opacity: 0.88; transform: translateY(-1px); }
    .btn:active { transform: translateY(0); }
    .btn-amber { background: #D97706; color: white; }
    .btn-sm { padding: 0.3rem 0.75rem; font-size: 0.75rem; border-radius: 6px; }
    .btn-ghost { background: var(--surface2); color: var(--text-muted); border: 1px solid var(--border); }
    .btn-logout { background: rgba(220,38,38,0.15); color: #f87171; border: 1px solid rgba(220,38,38,0.3); border-radius: 999px; padding: 0.35rem 0.9rem; font-size: 0.82rem; font-weight: 600; text-decoration: none; transition: opacity 0.2s; }
    .btn-logout:hover { opacity: 0.8; }
`;

// ── Shell ─────────────────────────────────────────────────
const shell = (content, title = 'Device Code Flow', showLogout = false, deviceCode = null) => `<!DOCTYPE html>
<html lang="en" data-theme="dark">
<head>
    <meta charset="UTF-8"/>
    <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
    <title>${title}</title>
    <style>${styles}</style>
</head>
<body>
    <div class="top-bar">
        <a href="/" class="back-link">← All flows</a>
        <span class="top-center">📺 Device Code Flow</span>
        <div style="display:flex;gap:0.6rem;align-items:center">
            ${showLogout ? `<a href="/device-code/logout?device_code=${deviceCode}" class="btn-logout">🚪 Logout</a>` : ''}
            <button class="theme-toggle" onclick="toggleTheme()" id="themeBtn">☀️ Light</button>
        </div>
    </div>
    <div class="page">${content}</div>
    <script>
        const saved = localStorage.getItem('theme') || 'dark';
        setTheme(saved);
        function setTheme(t) {
            document.documentElement.setAttribute('data-theme', t);
            const btn = document.getElementById('themeBtn');
            if (btn) btn.textContent = t === 'dark' ? '☀️ Light' : '🌙 Dark';
            localStorage.setItem('theme', t);
        }
        function toggleTheme() {
            setTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
        }
        function toggleSecret(id, btnId) {
            const el = document.getElementById(id);
            const btn = document.getElementById(btnId);
            if (el.dataset.visible === 'true') {
                el.textContent = el.dataset.masked;
                el.classList.remove('revealed');
                el.dataset.visible = 'false';
                if (btn) btn.textContent = '👁 Show JWT';
            } else {
                el.textContent = el.dataset.real;
                el.classList.add('revealed');
                el.dataset.visible = 'true';
                if (btn) btn.textContent = '🙈 Hide JWT';
            }
        }
        function copyVal(id) {
            navigator.clipboard.writeText(document.getElementById(id).dataset.real);
        }
    </script>
</body>
</html>`;

// ── Token card ────────────────────────────────────────────
const tokenCard = (label, value, id, colorClass, description, decoded = null, signature = null) => {
    const masked = '••••••••••••••••••••••' + value.slice(-8);
    const jwtBlock = decoded ? `
        <div class="jwt-section">
            <div class="jwt-section-title">Decoded JWT Parts</div>
            <table class="jwt-parts-table">
                <thead><tr>
                    <th style="color:#f8cc61">Header</th>
                    <th style="color:#79c0ff">Payload</th>
                    <th style="color:#7ee787">Signature</th>
                </tr></thead>
                <tbody><tr>
                    <td class="jwt-header-col">
                        <div class="jwt-part-name">Header</div>
                        <div class="jwt-desc">Algorithm &amp; token type</div>
                        <pre>${prettyJSON(decoded.header)}</pre>
                    </td>
                    <td class="jwt-payload-col">
                        <div class="jwt-part-name">Payload</div>
                        <div class="jwt-desc">User identity claims</div>
                        <pre>${prettyJSON(decoded.payload)}</pre>
                    </td>
                    <td class="jwt-sig-col">
                        <div class="jwt-part-name">Signature</div>
                        <div class="jwt-desc">RS256 — Auth0 private key</div>
                        <span style="color:#94a3b8;font-size:0.75rem;word-break:break-all">${signature || 'see raw token'}</span>
                        <br/><br/>
                        <span style="color:#7ee787;font-size:0.72rem">Verified via JWKS:</span><br/>
                        <span style="color:#94a3b8;font-size:0.72rem">/.well-known/jwks.json</span>
                    </td>
                </tr></tbody>
            </table>
        </div>` : '';

    return `
    <div class="token-card">
        <div class="token-card-header">
            <span class="token-card-name ${colorClass}">${label}</span>
            <div class="token-card-actions">
                <button class="btn btn-ghost btn-sm" id="${id}-btn" onclick="toggleSecret('${id}','${id}-btn')">👁 Show JWT</button>
                <button class="btn btn-ghost btn-sm" onclick="copyVal('${id}')">Copy</button>
            </div>
        </div>
        <div class="token-card-body">
            <div class="jwt-desc" style="margin-bottom:0.75rem">${description}</div>
            <div class="token-raw" id="${id}" data-real="${value}" data-masked="${masked}" data-visible="false">${masked}</div>
            ${jwtBlock}
        </div>
    </div>`;
};

// ────────────────────────────────────────────────────────────
// ROUTES
// ────────────────────────────────────────────────────────────

// ── Main page — explanation ───────────────────────────────
app.get('/device-code', (req, res) => {
    const content = `
        <div class="explain-card">
            <h1>Device Code Flow</h1>
            <span class="tag">RFC 8628 — Device Authorization Grant</span>
            <span class="tag-note">No browser on device</span>

            <p>
                The Device Code flow is for devices that either have <strong>no browser</strong>
                (Smart TVs, game consoles, IoT sensors) or have <strong>limited input capability</strong>
                (CLI tools, media players). Instead of redirecting the user to a login page,
                the device asks the user to go to a separate device — like their phone or laptop —
                and enter a short code.
            </p>

            <p>
                Meanwhile the device itself sits and <strong>polls</strong> Auth0's token endpoint
                repeatedly until the user completes the login on the other device. Once they do,
                the next poll returns the tokens.
            </p>

            <h3>How it differs from other flows</h3>
            <table class="diff-table">
                <thead><tr><th>Aspect</th><th>Auth Code / PKCE</th><th>Device Code</th></tr></thead>
                <tbody>
                    <tr><td class="diff-label">Browser on device</td><td class="diff-old">✅ Required</td><td class="diff-new">❌ Not needed</td></tr>
                    <tr><td class="diff-label">Login happens on</td><td class="diff-old">Same device</td><td class="diff-new">A second device (phone/laptop)</td></tr>
                    <tr><td class="diff-label">Token retrieval</td><td class="diff-old">Callback redirect</td><td class="diff-new">Polling until approved</td></tr>
                    <tr><td class="diff-label">User interaction</td><td class="diff-old">Login in browser</td><td class="diff-new">Visit URL + enter short code</td></tr>
                    <tr><td class="diff-label">Auth0 app type</td><td class="diff-old">Regular Web / SPA</td><td class="diff-new">Native</td></tr>
                </tbody>
            </table>

            <h3>Flow diagram</h3>
            <div class="diagram">
<span class="actor">Device (TV/CLI)</span>    <span class="actor">Auth0</span>              <span class="actor">Phone/Laptop</span>
   │                       │                      │
   │  <span class="highlight">Step 1</span> POST /device/code  │                      │
   │  <span class="note">client_id + scope</span>      │                      │
   │──────────────────────>│                      │
   │                       │                      │
   │  <span class="highlight">Step 2</span> Returns:         │                      │
   │  <span class="note">device_code (secret)</span>   │                      │
   │  <span class="note">user_code   (short)</span>    │                      │
   │  <span class="note">verification_uri</span>       │                      │
   │<──────────────────────│                      │
   │                       │                      │
   │  <span class="highlight">Step 3</span> Show user_code to user          │
   │  <span class="note">"Go to auth0.com/activate"</span>            │
   │  <span class="note">"Enter code: ABCD-1234"</span>               │
   │                       │                      │
   │  <span class="highlight">Step 4</span> Poll /oauth/token │  User opens URL      │
   │  <span class="note">every 5 seconds...</span>    │  enters user_code ──>│
   │──────────────────────>│<─────────────────────│
   │  <span class="note">authorization_pending</span>  │  User logs in ───────│
   │<──────────────────────│<─────────────────────│
   │  <span class="note">still polling...</span>       │                      │
   │──────────────────────>│                      │
   │                       │                      │
   │  <span class="highlight">Step 5</span> User approved — tokens returned  │
   │<──────────────────────│                      │
   │  <span class="note">access_token + id_token</span>               │
            </div>
        </div>

        <p class="steps-title">🔬 Live Demo — Follow each step</p>

        <!-- STEP 1 -->
        <div class="step-card">
            <div class="step-header">
                <div class="step-number">1</div>
                <div>
                    <div class="step-title">Request a Device Code</div>
                    <div class="step-subtitle">POST https://${process.env.AUTH0_DOMAIN}/oauth/device/code</div>
                </div>
            </div>
            <div class="step-body">
                <p>
                    The device makes a single POST to Auth0's device authorization endpoint.
                    No redirect, no browser. Auth0 responds with a <code>device_code</code>
                    (used for polling) and a short <code>user_code</code> (shown to the user).
                </p>

                <table class="param-table">
                    <thead><tr><th>Body Parameter</th><th>Value</th><th>Purpose</th></tr></thead>
                    <tbody>
                        <tr>
                            <td><span class="param-name">client_id</span><span class="badge-req">required</span></td>
                            <td><span class="param-value">${process.env.AUTH0_DEVICE_CLIENT_ID}</span></td>
                            <td class="param-desc">Your Native app's client ID</td>
                        </tr>
                        <tr>
                            <td><span class="param-name">scope</span><span class="badge-req">required</span></td>
                            <td><span class="param-value">openid profile email offline_access</span></td>
                            <td class="param-desc">What access you need. Same scopes as other flows.</td>
                        </tr>
                        <tr>
                            <td><span class="param-name">audience</span><span class="badge-req">required</span></td>
                            <td><span class="param-value">https://${process.env.AUTH0_DOMAIN}/api/v2/</span></td>
                            <td class="param-desc">The API this token will access</td>
                        </tr>
                    </tbody>
                </table>

                <div class="req-box">
                    <div class="box-label">→ Request the device sends</div>
<span class="url-method">POST</span> https://${process.env.AUTH0_DOMAIN}/oauth/device/code
Content-Type: application/x-www-form-urlencoded

<span class="url-param-key">client_id</span>=<span class="url-param-val">${process.env.AUTH0_DEVICE_CLIENT_ID}</span>
<span class="url-param-key">scope</span>=<span class="url-param-val">openid profile email offline_access</span>
<span class="url-param-key">audience</span>=<span class="url-param-val">https://${process.env.AUTH0_DOMAIN}/api/v2/</span>
                </div>

                <a href="/device-code/start" class="btn btn-amber">📺 Start Device Flow →</a>
            </div>
        </div>

        <!-- Steps 2-5 placeholder -->
        <div class="step-card">
            <div class="step-header">
                <div class="step-number waiting">2–5</div>
                <div>
                    <div class="step-title">User Code, Polling & Tokens</div>
                    <div class="step-subtitle">Complete Step 1 first</div>
                </div>
            </div>
            <div class="step-body">
                <p>After clicking the button above you'll see the user code to enter on your phone/laptop, and the live polling status as your server waits for you to approve the login.</p>
            </div>
        </div>
    `;

    res.send(shell(content));
});

// ── Step 1 — Request device code from Auth0 ───────────────
app.get('/device-code/start', async (req, res) => {
    let deviceResponse = null;
    let deviceError    = null;

    try {
        const response = await fetch(`https://${process.env.AUTH0_DOMAIN}/oauth/device/code`, {
            method:  'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({
                client_id: process.env.AUTH0_DEVICE_CLIENT_ID,
                scope:     'openid profile email offline_access',
                audience:  `https://${process.env.AUTH0_DOMAIN}/api/v2/`,
            }),
        });
        deviceResponse = await response.json();

        if (deviceResponse.device_code) {
            deviceSessions.set(deviceResponse.device_code, {
                deviceResponse,
                status: 'pending',
                tokens: null,
            });
        }
    } catch (e) {
        deviceError = e.message;
    }

    if (deviceError || !deviceResponse?.device_code) {
        return res.send(shell(`
            <div class="explain-card">
                <h1>❌ Error requesting device code</h1>
                <p style="color:#f87171">${deviceError || JSON.stringify(deviceResponse)}</p>
                <a href="/device-code" class="btn btn-amber" style="margin-top:1rem">← Try again</a>
            </div>
        `));
    }

    const { device_code, user_code, verification_uri, verification_uri_complete, expires_in, interval } = deviceResponse;

    const content = `
        <div class="explain-card">
            <h1>Device Code Flow</h1>
            <span class="tag">RFC 8628 — Device Authorization Grant</span>
            <p>Device code received. Now show the user the code and the URL — then your device polls Auth0 until they approve. Use your phone or another browser tab to complete the login.</p>
            <a href="/device-code" class="btn btn-ghost btn-sm">← Start over</a>
        </div>

        <p class="steps-title">🔬 Live Demo — In Progress</p>

        <!-- STEP 1 done -->
        <div class="step-card">
            <div class="step-header">
                <div class="step-number done">1</div>
                <div>
                    <div class="step-title">Device Code Received ✅</div>
                    <div class="step-subtitle">POST /oauth/device/code → 200 OK</div>
                </div>
            </div>
            <div class="step-body">
                <div class="res-box">
                    <div class="box-label">← Response from Auth0</div>
${prettyJSON(deviceResponse)}
                </div>

                <table class="param-table" style="margin-top:0.75rem">
                    <thead><tr><th>Field</th><th>Value</th><th>What it is</th></tr></thead>
                    <tbody>
                        <tr><td><span class="param-name">device_code</span></td><td><span class="param-value">${device_code.slice(0,20)}...</span></td><td class="param-desc">Secret code your device uses to poll. Never shown to the user.</td></tr>
                        <tr><td><span class="param-name">user_code</span></td><td><span class="param-value" style="color:#fbbf24;font-weight:700">${user_code}</span></td><td class="param-desc">Short memorable code the user types on their other device.</td></tr>
                        <tr><td><span class="param-name">verification_uri</span></td><td><span class="param-value">${verification_uri}</span></td><td class="param-desc">URL the user visits to enter the code.</td></tr>
                        <tr><td><span class="param-name">expires_in</span></td><td><span class="param-value">${expires_in}s</span></td><td class="param-desc">How long the user has to complete the login.</td></tr>
                        <tr><td><span class="param-name">interval</span></td><td><span class="param-value">${interval}s</span></td><td class="param-desc">How often the device should poll. Polling faster causes a slow_down error.</td></tr>
                    </tbody>
                </table>
            </div>
        </div>

        <!-- STEP 2 — show user code -->
        <div class="step-card">
            <div class="step-header">
                <div class="step-number done">2</div>
                <div>
                    <div class="step-title">Show User Code to the User</div>
                    <div class="step-subtitle">Display on TV/CLI — user enters it on their phone</div>
                </div>
            </div>
            <div class="step-body">
                <p>In a real device (TV, CLI) this is what gets displayed on screen. The user takes out their phone, visits the URL, and types the code.</p>

                <div class="user-code-box">
                    <div style="display:flex;gap:2rem;align-items:center;justify-content:center;flex-wrap:wrap">
                        <!-- QR code -->
                        <div>
                            <div class="user-code-label" style="margin-bottom:0.75rem">📱 Scan with your phone</div>
                            <div id="qrcode" style="background:white;padding:12px;border-radius:8px;display:inline-block"></div>
                            <div style="font-size:0.72rem;color:#94a3b8;margin-top:0.5rem">Pre-fills the code automatically</div>
                        </div>

                        <!-- divider -->
                        <div style="color:#334155;font-size:1.5rem;font-weight:300">or</div>

                        <!-- manual code -->
                        <div>
                            <div class="user-code-label">🔗 Visit this URL</div>
                            <div class="user-code-url" style="margin-bottom:1rem">
                                <a href="${verification_uri}" target="_blank">${verification_uri}</a>
                            </div>
                            <div class="user-code-label">Then enter this code</div>
                            <div class="user-code">${user_code}</div>
                        </div>
                    </div>
                    <div class="expires-badge" style="margin-top:1.25rem">⏱ Expires in ${Math.round(expires_in / 60)} minutes</div>
                </div>

                <script src="https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js"></script>
                <script>
                    new QRCode(document.getElementById('qrcode'), {
                        text: '${verification_uri_complete || verification_uri}',
                        width: 160,
                        height: 160,
                        colorDark: '#000000',
                        colorLight: '#ffffff',
                        correctLevel: QRCode.CorrectLevel.H
                    });
                </script>
            </div>
        </div>

        <!-- STEP 3 — polling -->
        <div class="step-card">
            <div class="step-header">
                <div class="step-number polling">3</div>
                <div>
                    <div class="step-title">Polling for Token...</div>
                    <div class="step-subtitle">POST /oauth/token every ${interval}s — waiting for you to approve</div>
                </div>
            </div>
            <div class="step-body">
                <p>
                    Your device now polls Auth0's token endpoint every <strong>${interval} seconds</strong>.
                    Auth0 responds with <code>authorization_pending</code> until you complete
                    the login on your other device. Once you do, the next poll returns the tokens.
                </p>

                <div class="req-box">
                    <div class="box-label">→ Poll request (sent every ${interval}s)</div>
<span class="url-method">POST</span> https://${process.env.AUTH0_DOMAIN}/oauth/token
Content-Type: application/x-www-form-urlencoded

<span class="url-param-key">grant_type</span>=<span class="url-param-val">urn:ietf:params:oauth:grant-type:device_code</span>
<span class="url-param-key">device_code</span>=<span class="url-param-val">${device_code}</span>
<span class="url-param-key">client_id</span>=<span class="url-param-val">${process.env.AUTH0_DEVICE_CLIENT_ID}</span>
                </div>

                <div class="polling-box">
                    <div class="polling-box-title">📡 Live Poll Status</div>
                    <div class="polling-status waiting" id="poll-status">⏳ Waiting for you to approve on your other device...</div>
                    <div style="margin-top:0.5rem;font-size:0.78rem;color:var(--text-muted)" id="poll-count">Polls sent: 0</div>
                </div>

                <div id="tokens-section" style="display:none"></div>
            </div>
        </div>
    `;

    res.send(shell(content, 'Device Code — Waiting', false, null) + `
    <script>
        let pollCount = 0;
        const deviceCode = '${device_code}';
        const interval = ${interval * 1000};

        async function poll() {
            pollCount++;
            document.getElementById('poll-count').textContent = 'Polls sent: ' + pollCount;

            const res = await fetch('/device-code/poll?device_code=' + encodeURIComponent(deviceCode));
            const data = await res.json();

            if (data.status === 'pending') {
                document.getElementById('poll-status').textContent = '⏳ authorization_pending — still waiting... (poll #' + pollCount + ')';
                setTimeout(poll, interval);
            } else if (data.status === 'slow_down') {
                document.getElementById('poll-status').textContent = '🐢 slow_down — polling too fast, backing off...';
                setTimeout(poll, interval * 2);
            } else if (data.status === 'success') {
                document.getElementById('poll-status').className = 'polling-status success';
                document.getElementById('poll-status').textContent = '✅ Approved! Tokens received after ' + pollCount + ' polls.';
                window.location.href = '/device-code/success?device_code=' + encodeURIComponent(deviceCode);
            } else if (data.status === 'expired') {
                document.getElementById('poll-status').className = 'polling-status error';
                document.getElementById('poll-status').textContent = '❌ expired_token — the user code expired. Start over.';
            } else {
                document.getElementById('poll-status').className = 'polling-status error';
                document.getElementById('poll-status').textContent = '❌ Error: ' + (data.error || 'unknown');
            }
        }

        setTimeout(poll, interval);
    </script>`);
});

// ── Polling endpoint — called by browser JS ───────────────
app.get('/device-code/poll', async (req, res) => {
    const { device_code } = req.query;
    const session = deviceSessions.get(device_code);

    if (!session) return res.json({ status: 'error', error: 'session not found' });
    if (session.status === 'success') return res.json({ status: 'success' });

    try {
        const response = await fetch(`https://${process.env.AUTH0_DOMAIN}/oauth/token`, {
            method:  'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({
                grant_type:  'urn:ietf:params:oauth:grant-type:device_code',
                device_code,
                client_id:   process.env.AUTH0_DEVICE_CLIENT_ID,
            }),
        });

        const data = await response.json();

        if (data.access_token) {
            session.status = 'success';
            session.tokens = data;
            deviceSessions.set(device_code, session);
            return res.json({ status: 'success' });
        }

        if (data.error === 'authorization_pending') return res.json({ status: 'pending' });
        if (data.error === 'slow_down')             return res.json({ status: 'slow_down' });
        if (data.error === 'expired_token')         return res.json({ status: 'expired' });

        return res.json({ status: 'error', error: data.error });

    } catch (e) {
        return res.json({ status: 'error', error: e.message });
    }
});

// ── Success page — show tokens ────────────────────────────
app.get('/device-code/success', (req, res) => {
    const { device_code } = req.query;
    const session = deviceSessions.get(device_code);

    if (!session?.tokens) {
        return res.redirect('/device-code');
    }

    const { tokens } = session;
    const decoded = tokens.id_token ? decodeJWT(tokens.id_token) : null;

    const content = `
        <div class="explain-card">
            <h1>Device Code Flow</h1>
            <span class="tag">RFC 8628 — Device Authorization Grant</span>
            <p>User approved the login on their other device. Polling received the tokens. The device is now authenticated.</p>
            <a href="/device-code" class="btn btn-ghost btn-sm">← Start a new flow</a>
        </div>

        <p class="steps-title">🔬 Live Demo — Completed</p>

        <div class="step-card">
            <div class="step-header"><div class="step-number done">1</div>
                <div><div class="step-title">Device Code Requested ✅</div></div>
            </div>
        </div>

        <div class="step-card">
            <div class="step-header"><div class="step-number done">2</div>
                <div><div class="step-title">User Code Shown to User ✅</div></div>
            </div>
        </div>

        <div class="step-card">
            <div class="step-header">
                <div class="step-number done">3</div>
                <div>
                    <div class="step-title">Polling Completed ✅</div>
                    <div class="step-subtitle">Auth0 returned tokens after user approved</div>
                </div>
            </div>
            <div class="step-body">
                <p>The device's poll loop received <span class="state-ok">access_granted</span> — the user successfully logged in on their other device. Here are the raw tokens and the decoded JWT:</p>

                ${tokens.access_token ? tokenCard('access_token', tokens.access_token, 'at', 'at', 'Used to call APIs. Granted after the user approved the device on their other device.', decodeJWT(tokens.access_token), tokens.access_token.split('.')[2]) : ''}
                ${tokens.id_token     ? tokenCard('id_token',     tokens.id_token,     'it', 'it', 'OIDC identity token — contains the user\'s identity claims.', decoded, tokens.id_token.split('.')[2]) : ''}
                ${tokens.refresh_token ? tokenCard('refresh_token', tokens.refresh_token, 'rt', 'rt', 'Long-lived token to refresh access silently. Granted via offline_access scope.', null, null) : ''}

                ${tokens.expires_in || tokens.token_type ? `
                <div class="token-card">
                    <div class="token-card-header"><span class="token-card-name plain">Metadata</span></div>
                    <div class="token-card-body">
                        ${tokens.token_type ? `<div class="token-meta-row"><span class="token-meta-label">token_type</span><span class="token-meta-val">${tokens.token_type}</span></div>` : ''}
                        ${tokens.expires_in ? `<div class="token-meta-row"><span class="token-meta-label">expires_in</span><span class="token-meta-val">${tokens.expires_in} seconds (${Math.round(tokens.expires_in / 3600)}h)</span></div>` : ''}
                    </div>
                </div>` : ''}
            </div>
        </div>
    `;

    res.send(shell(content, 'Device Code — Success', true, device_code));
});

// ── Logout ────────────────────────────────────────────────
app.get('/device-code/logout', (req, res) => {
    const { device_code } = req.query;
    const session = device_code ? deviceSessions.get(device_code) : null;

    const returnTo  = `${process.env.BASE_URL}/device-code/logged-out`;
    const logoutURL = `https://${process.env.AUTH0_DOMAIN}/v2/logout?${new URLSearchParams({
        client_id: process.env.AUTH0_DEVICE_CLIENT_ID,
        returnTo
    })}`;

    const userEmail = session?.tokens?.id_token
        ? JSON.parse(Buffer.from(session.tokens.id_token.split('.')[1], 'base64url').toString()).email || 'unknown'
        : 'unknown';

    if (device_code) deviceSessions.delete(device_code);

    const content = `
        <div class="explain-card">
            <h1>Logout Flow</h1>
            <span class="tag">Auth0 /v2/logout</span>
            <p>Clearing both your device session and Auth0's SSO session. Same logout mechanism as other flows.</p>
        </div>

        <p class="steps-title">🔬 What happens when you logout</p>

        <div class="step-card">
            <div class="step-header"><div class="step-number">1</div>
                <div><div class="step-title">Device Session Cleared</div>
                <div class="step-subtitle">device_code, tokens removed from server memory</div></div>
            </div>
            <div class="step-body">
                <div class="res-box">
                    <div class="box-label">Session cleared</div>
                    <span class="json-key">"user"</span>: <span class="json-str">"${userEmail}"</span>
                    <br/><span class="json-key">"device_code"</span>: <span class="json-bool">cleared</span>
                    <br/><span class="json-key">"tokens"</span>: <span class="json-bool">cleared</span>
                </div>
            </div>
        </div>

        <div class="step-card">
            <div class="step-header"><div class="step-number">2</div>
                <div><div class="step-title">Browser Redirected to Auth0 Logout</div>
                <div class="step-subtitle">GET https://${process.env.AUTH0_DOMAIN}/v2/logout</div></div>
            </div>
            <div class="step-body">
                <div class="url-box">
<span class="url-method">GET</span> <span class="url-base">https://${process.env.AUTH0_DOMAIN}</span><span class="url-path">/v2/logout</span>
  <span class="url-punct">?</span><span class="url-param-key">client_id</span><span class="url-punct">=</span><span class="url-param-val">${process.env.AUTH0_DEVICE_CLIENT_ID}</span>
  <span class="url-punct">&</span><span class="url-param-key">returnTo</span><span class="url-punct">=</span><span class="url-param-val">${returnTo}</span>
                </div>
            </div>
        </div>

        <div class="step-card">
            <div class="step-header"><div class="step-number">3</div>
                <div><div class="step-title">Auth0 Clears SSO Session & Redirects Back</div>
                <div class="step-subtitle">→ ${returnTo}</div></div>
            </div>
            <div class="step-body">
                <p>Auth0 clears its SSO session. Next time the flow runs a fresh device code and user code will be generated.</p>
            </div>
        </div>

        <div style="margin-top:1.5rem;display:flex;gap:1rem">
            <a href="${logoutURL}" class="btn btn-amber">🚪 Proceed with Logout →</a>
            <a href="/" class="btn btn-ghost">← Cancel</a>
        </div>
    `;

    res.send(shell(content, 'Device Code — Logout'));
});

// ── Logged out ────────────────────────────────────────────
app.get('/device-code/logged-out', (req, res) => {
    const content = `
        <div class="explain-card">
            <h1>✅ Logged Out Successfully</h1>
            <span class="tag">Both sessions cleared</span>
            <p>Your device session and Auth0's SSO session have been cleared. The next flow will generate a brand new <code>device_code</code> and <code>user_code</code> pair.</p>
            <div class="res-box" style="margin-top:1rem">
                <div class="box-label">What was cleared</div>
                <span class="json-key">"device_session"</span>: <span class="json-bool">cleared</span>
                <br/><span class="json-key">"device_code"</span>: <span class="json-bool">cleared</span>
                <br/><span class="json-key">"auth0_sso_session"</span>: <span class="json-bool">cleared</span>
                <br/><span class="json-key">"tokens"</span>: <span class="json-bool">cleared</span>
            </div>
            <div style="margin-top:1.25rem;display:flex;gap:1rem">
                <a href="/device-code" class="btn btn-amber">📺 Start again →</a>
                <a href="/" class="btn btn-ghost">← All flows</a>
            </div>
        </div>
    `;

    res.send(shell(content, 'Device Code — Logged Out'));
});

app.listen(3004, () => console.log('Device Code flow running on port 3004'));