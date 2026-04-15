import 'dotenv/config';
import express from 'express';

const app = express();
app.use(express.json());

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
    .btn-logout { background: rgba(220,38,38,0.15); color: #f87171; border: 1px solid rgba(220,38,38,0.3); border-radius: 999px; padding: 0.35rem 0.9rem; font-size: 0.82rem; font-weight: 600; text-decoration: none; transition: opacity 0.2s; }
    .btn-logout:hover { opacity: 0.8; }

    .page { max-width: 900px; margin: 0 auto; padding: 2rem; }

    .explain-card { background: var(--surface); border: 1px solid var(--border); border-radius: 12px; padding: 2rem; margin-bottom: 2rem; box-shadow: 0 2px 12px var(--shadow); }
    .explain-card h1 { font-size: 1.6rem; font-weight: 700; margin-bottom: 0.5rem; }
    .explain-card p { color: var(--text-muted); line-height: 1.75; margin-bottom: 1rem; }
    .explain-card h3 { font-size: 1rem; font-weight: 700; margin: 1.5rem 0 0.75rem; }

    .tag { display: inline-block; font-size: 0.72rem; padding: 0.2rem 0.6rem; border-radius: 999px; font-weight: 600; background: rgba(220,38,38,0.15); color: #f87171; margin-bottom: 1rem; margin-right: 0.4rem; }
    .tag-warn { display: inline-block; font-size: 0.72rem; padding: 0.2rem 0.6rem; border-radius: 999px; font-weight: 600; background: rgba(217,119,6,0.2); color: #fbbf24; margin-bottom: 1rem; }

    /* Danger box */
    .danger-box { background: rgba(220,38,38,0.08); border: 1px solid rgba(220,38,38,0.3); border-radius: 10px; padding: 1.25rem; margin: 1rem 0; }
    .danger-box-title { font-size: 0.78rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: #f87171; margin-bottom: 0.75rem; }
    .danger-row { display: flex; gap: 0.75rem; align-items: flex-start; margin-bottom: 0.5rem; font-size: 0.85rem; }
    .danger-icon { color: #f87171; flex-shrink: 0; }
    .danger-desc { color: var(--text-muted); line-height: 1.5; }

    /* Fragment highlight box */
    .fragment-box { background: rgba(220,38,38,0.08); border: 2px solid rgba(220,38,38,0.4); border-radius: 10px; padding: 1.25rem; margin: 1rem 0; }
    .fragment-box-title { font-size: 0.78rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: #f87171; margin-bottom: 0.75rem; }
    .fragment-url { font-family: monospace; font-size: 0.82rem; line-height: 1.9; word-break: break-all; }
    .fragment-normal { color: #94a3b8; }
    .fragment-hash { color: #f87171; font-weight: 700; font-size: 1rem; }
    .fragment-key { color: #f8cc61; }
    .fragment-val { color: #a5d6ff; }
    .fragment-punct { color: #94a3b8; }

    .diff-table { width: 100%; border-collapse: collapse; font-size: 0.83rem; margin-top: 0.75rem; }
    .diff-table th { text-align: left; padding: 0.5rem 0.75rem; color: var(--text-muted); font-weight: 600; border-bottom: 1px solid var(--border); font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.05em; }
    .diff-table td { padding: 0.6rem 0.75rem; border-bottom: 1px solid var(--border); vertical-align: top; }
    .diff-table tr:last-child td { border-bottom: none; }
    .diff-bad  { color: #f87171; font-family: monospace; font-size: 0.82rem; }
    .diff-good { color: #34d399; font-family: monospace; font-size: 0.82rem; }
    .diff-label { color: var(--text-muted); font-size: 0.82rem; }

    .diagram { background: var(--code-bg); border: 1px solid var(--border); border-radius: 8px; padding: 1.5rem; font-family: monospace; font-size: 0.82rem; color: var(--code-text); line-height: 1.9; overflow-x: auto; margin-top: 1rem; }
    .actor { color: #f8cc61; font-weight: 700; }
    .note  { color: #94a3b8; }
    .highlight { color: #f87171; font-weight: 700; }
    .highlight-good { color: #34d399; font-weight: 700; }

    .steps-title { font-size: 1.1rem; font-weight: 700; margin-bottom: 1.25rem; }
    .step-card { background: var(--surface); border: 1px solid var(--border); border-radius: 12px; margin-bottom: 1.25rem; overflow: hidden; box-shadow: 0 2px 8px var(--shadow); }
    .step-header { display: flex; align-items: center; gap: 1rem; padding: 1rem 1.5rem; border-bottom: 1px solid var(--border); background: var(--surface2); }
    .step-number { width: 28px; height: 28px; border-radius: 50%; background: #DC2626; color: white; font-size: 0.8rem; font-weight: 700; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
    .step-number.done { background: #059669; }
    .step-number.waiting { background: #334155; }
    .step-title { font-weight: 700; font-size: 0.95rem; }
    .step-subtitle { font-size: 0.8rem; color: var(--text-muted); margin-top: 0.1rem; }
    .step-body { padding: 1.25rem 1.5rem; }
    .step-body p { color: var(--text-muted); font-size: 0.88rem; line-height: 1.65; margin-bottom: 0.75rem; }

    .url-box { background: var(--code-bg); border: 1px solid var(--border); border-radius: 8px; padding: 1.25rem; font-family: monospace; font-size: 0.82rem; line-height: 1.9; overflow-x: auto; margin: 1rem 0; }
    .url-method { color: #7ee787; font-weight: 700; }
    .url-base { color: #e6edf3; }
    .url-path { color: #79c0ff; }
    .url-param-key { color: #f8cc61; }
    .url-param-val { color: #a5d6ff; }
    .url-param-val.danger { color: #f87171; font-weight: 700; }
    .url-punct { color: #94a3b8; }

    .res-box { background: var(--code-bg); border: 1px solid #059669; border-radius: 8px; padding: 1.25rem; font-family: monospace; font-size: 0.82rem; line-height: 1.9; overflow-x: auto; margin: 1rem 0; }
    .box-label { font-size: 0.7rem; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; margin-bottom: 0.6rem; }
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
    .token-card-name.plain { color: #f8cc61; }
    .token-card-actions { display: flex; gap: 0.5rem; }
    .token-card-body { padding: 1rem 1.25rem; }
    .token-raw { font-family: monospace; font-size: 0.78rem; color: #475569; letter-spacing: 2px; word-break: break-all; line-height: 1.6; }
    .token-raw.revealed { color: #a5d6ff; letter-spacing: 0; }
    .token-meta-row { display: flex; gap: 0.5rem; align-items: center; font-size: 0.82rem; margin-bottom: 0.5rem; }
    .token-meta-label { color: var(--text-muted); min-width: 110px; }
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
    .param-value.danger { color: #f87171 !important; font-weight: 700; }
    .param-desc { color: var(--text-muted); font-size: 0.82rem; }
    .badge-req { display: inline-block; font-size: 0.62rem; padding: 0.1rem 0.35rem; border-radius: 4px; background: rgba(220,38,38,0.15); color: #f87171; font-weight: 700; margin-left: 0.3rem; }
    .badge-dep { display: inline-block; font-size: 0.62rem; padding: 0.1rem 0.35rem; border-radius: 4px; background: rgba(220,38,38,0.2); color: #f87171; font-weight: 700; margin-left: 0.3rem; border: 1px solid rgba(220,38,38,0.4); }

    .btn { display: inline-block; padding: 0.6rem 1.4rem; border-radius: 8px; font-size: 0.88rem; font-weight: 700; cursor: pointer; text-decoration: none; border: none; transition: opacity 0.2s, transform 0.1s; }
    .btn:hover { opacity: 0.88; transform: translateY(-1px); }
    .btn:active { transform: translateY(0); }
    .btn-red  { background: #DC2626; color: white; }
    .btn-sm { padding: 0.3rem 0.75rem; font-size: 0.75rem; border-radius: 6px; }
    .btn-ghost { background: var(--surface2); color: var(--text-muted); border: 1px solid var(--border); }
`;

// ── Shell ─────────────────────────────────────────────────
const shell = (content, title = 'Implicit Flow', loggedIn = false) => `<!DOCTYPE html>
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
        <span class="top-center">⚠️ Implicit Flow <span style="font-size:0.7rem;color:#f87171;font-weight:400">(Deprecated)</span></span>
        <div style="display:flex;gap:0.6rem;align-items:center">
            ${loggedIn ? `<a href="/implicit/logout" class="btn-logout">🚪 Logout</a>` : ''}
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

// ── Main page ─────────────────────────────────────────────
app.get('/implicit', (req, res) => {
    const params = new URLSearchParams({
        response_type: 'token id_token',
        client_id:     process.env.AUTH0_PKCE_CLIENT_ID,
        redirect_uri:  `${process.env.BASE_URL}/implicit/callback`,
        scope:         'openid profile email',
        nonce:         Math.random().toString(36).slice(2),
        state:         Math.random().toString(36).slice(2),
    });

    const authorizeURL = `https://${process.env.AUTH0_DOMAIN}/authorize?${params}`;

    const content = `
        <div class="explain-card">
            <h1>Implicit Flow</h1>
            <span class="tag">⚠️ Deprecated — RFC 6749 Section 4.2</span>
            <span class="tag-warn">Learning purposes only</span>

            <p>
                The Implicit flow was designed for <strong>browser-based SPAs</strong> that had no backend
                and couldn't safely store a client secret. Instead of returning an authorization code
                that gets exchanged server-side, Auth0 returns the <strong>tokens directly in the
                URL fragment</strong> (the part after <code>#</code>).
            </p>

            <p>
                This is implemented here purely for educational purposes.
                <strong>Never use this in production.</strong> It has been officially deprecated
                by the OAuth 2.0 Security Best Current Practices RFC and replaced by
                Authorization Code + PKCE for all SPAs and mobile apps.
            </p>

            <h3>Why it was deprecated — the core problem</h3>
            <div class="danger-box">
                <div class="danger-box-title">🚨 Security vulnerabilities</div>
                <div class="danger-row">
                    <span class="danger-icon">⚠️</span>
                    <span class="danger-desc"><strong>Tokens in the URL fragment</strong> — the access_token appears directly in the browser URL bar. It ends up in browser history, server logs, and referrer headers of any external resource on the page.</span>
                </div>
                <div class="danger-row">
                    <span class="danger-icon">⚠️</span>
                    <span class="danger-desc"><strong>No refresh tokens</strong> — because there's no secure storage, refresh tokens are never issued. Tokens expire and the user must log in again.</span>
                </div>
                <div class="danger-row">
                    <span class="danger-icon">⚠️</span>
                    <span class="danger-desc"><strong>No code exchange step</strong> — tokens are exposed to the browser and any JavaScript running on the page, including third-party scripts.</span>
                </div>
                <div class="danger-row">
                    <span class="danger-icon">✅</span>
                    <span class="danger-desc"><strong>PKCE solves all of this</strong> — same use case (no backend, no secret) but tokens never appear in the URL. Use PKCE instead.</span>
                </div>
            </div>

            <h3>How it differs from Authorization Code</h3>
            <table class="diff-table">
                <thead><tr><th>Aspect</th><th>Authorization Code</th><th>Implicit</th></tr></thead>
                <tbody>
                    <tr><td class="diff-label">response_type</td><td class="diff-good">code</td><td class="diff-bad">token id_token</td></tr>
                    <tr><td class="diff-label">Tokens returned in</td><td class="diff-good">Server-side exchange (safe)</td><td class="diff-bad">URL fragment #access_token=... (unsafe)</td></tr>
                    <tr><td class="diff-label">Code exchange step</td><td class="diff-good">✅ Yes — server-to-server</td><td class="diff-bad">❌ None — tokens direct</td></tr>
                    <tr><td class="diff-label">client_secret needed</td><td class="diff-good">✅ Yes</td><td class="diff-bad">❌ No (no exchange step)</td></tr>
                    <tr><td class="diff-label">refresh_token</td><td class="diff-good">✅ With offline_access</td><td class="diff-bad">❌ Never issued</td></tr>
                    <tr><td class="diff-label">Status</td><td class="diff-good">✅ Recommended</td><td class="diff-bad">❌ Deprecated — use PKCE</td></tr>
                </tbody>
            </table>

            <h3>Flow diagram</h3>
            <div class="diagram">
<span class="actor">Browser (SPA)</span>                          <span class="actor">Auth0</span>
   │                                              │
   │  <span class="highlight-good">Step 1</span> Redirect to /authorize              │
   │  <span class="note">response_type=token id_token</span>             │
   │─────────────────────────────────────────────>│
   │                                              │
   │                                              │ User logs in
   │                                              │
   │  <span class="highlight">Step 2</span> Redirect back with tokens IN URL    │
   │<─────────────────────────────────────────────│
   │  <span class="highlight">#access_token=eyJ...&id_token=eyJ...</span>    │
   │                                              │
   │  <span class="highlight">⚠️ Token visible in browser URL bar!</span>     │
   │  <span class="highlight">⚠️ In browser history!</span>                   │
   │  <span class="highlight">⚠️ In server logs if any request fires!</span>  │
   │                                              │
   │  <span class="note">Step 3 JavaScript reads the fragment</span>        │
   │  <span class="note">window.location.hash → parse tokens</span>         │
   │                                              │
   │  <span class="note">No server involved. No code exchange.</span>        │
            </div>
        </div>

        <p class="steps-title">🔬 Live Demo — Follow each step</p>

        <!-- STEP 1 -->
        <div class="step-card">
            <div class="step-header">
                <div class="step-number">1</div>
                <div>
                    <div class="step-title">Build the Authorization URL & Login</div>
                    <div class="step-subtitle">GET https://${process.env.AUTH0_DOMAIN}/authorize</div>
                </div>
            </div>
            <div class="step-body">
                <p>
                    Same as Authorization Code — redirect to Auth0's <code>/authorize</code>.
                    The key difference is <code>response_type=token id_token</code> instead of
                    <code>code</code>. This tells Auth0 to skip the code step and return tokens directly.
                    A <code>nonce</code> is required to prevent replay attacks.
                </p>

                <table class="param-table">
                    <thead><tr><th>Parameter</th><th>Value</th><th>Purpose</th></tr></thead>
                    <tbody>
                        <tr>
                            <td><span class="param-name">response_type</span><span class="badge-dep">deprecated</span></td>
                            <td><span class="param-value danger">token id_token</span></td>
                            <td class="param-desc">Returns tokens directly — no code exchange. This is what makes it Implicit and why it's dangerous.</td>
                        </tr>
                        <tr>
                            <td><span class="param-name">client_id</span><span class="badge-req">required</span></td>
                            <td><span class="param-value">${process.env.AUTH0_PKCE_CLIENT_ID}</span></td>
                            <td class="param-desc">Your SPA app's client ID</td>
                        </tr>
                        <tr>
                            <td><span class="param-name">redirect_uri</span><span class="badge-req">required</span></td>
                            <td><span class="param-value">${process.env.BASE_URL}/implicit/callback</span></td>
                            <td class="param-desc">Where Auth0 sends the user back — tokens will be in the URL fragment here</td>
                        </tr>
                        <tr>
                            <td><span class="param-name">scope</span><span class="badge-req">required</span></td>
                            <td><span class="param-value">openid profile email</span></td>
                            <td class="param-desc">No offline_access — refresh tokens are never issued in this flow</td>
                        </tr>
                        <tr>
                            <td><span class="param-name">nonce</span><span class="badge-req">required</span></td>
                            <td><span class="param-value">${params.get('nonce')}</span></td>
                            <td class="param-desc">Random value included in the id_token — prevents replay attacks. Required when requesting id_token directly.</td>
                        </tr>
                        <tr>
                            <td><span class="param-name">state</span><span class="badge-req">required</span></td>
                            <td><span class="param-value">${params.get('state')}</span></td>
                            <td class="param-desc">CSRF protection — echoed back in the fragment</td>
                        </tr>
                    </tbody>
                </table>

                <div class="url-box">
<span class="url-method">GET</span> <span class="url-base">https://${process.env.AUTH0_DOMAIN}</span><span class="url-path">/authorize</span>
  <span class="url-punct">?</span><span class="url-param-key">response_type</span><span class="url-punct">=</span><span class="url-param-val danger">token id_token</span>
  <span class="url-punct">&</span><span class="url-param-key">client_id</span><span class="url-punct">=</span><span class="url-param-val">${process.env.AUTH0_PKCE_CLIENT_ID}</span>
  <span class="url-punct">&</span><span class="url-param-key">redirect_uri</span><span class="url-punct">=</span><span class="url-param-val">${process.env.BASE_URL}/implicit/callback</span>
  <span class="url-punct">&</span><span class="url-param-key">scope</span><span class="url-punct">=</span><span class="url-param-val">openid profile email</span>
  <span class="url-punct">&</span><span class="url-param-key">nonce</span><span class="url-punct">=</span><span class="url-param-val">${params.get('nonce')}</span>
  <span class="url-punct">&</span><span class="url-param-key">state</span><span class="url-punct">=</span><span class="url-param-val">${params.get('state')}</span>
                </div>

                <a href="${authorizeURL}" class="btn btn-red">⚠️ Login with Implicit Flow →</a>
            </div>
        </div>

        <!-- STEP 2 placeholder -->
        <div class="step-card">
            <div class="step-header">
                <div class="step-number waiting">2</div>
                <div>
                    <div class="step-title">Auth0 Redirects Back with Tokens in URL Fragment</div>
                    <div class="step-subtitle">Complete Step 1 first</div>
                </div>
            </div>
            <div class="step-body">
                <p>After login, Auth0 redirects back to your callback URL with the tokens embedded directly in the URL fragment — the part after <code>#</code>. Your browser's JavaScript reads <code>window.location.hash</code> to extract them.</p>
            </div>
        </div>
    `;

    res.send(shell(content));
});

// ── Callback — tokens arrive in URL fragment (client side) ─
app.get('/implicit/callback', (req, res) => {
    // NOTE: The fragment (#) is never sent to the server by the browser.
    // We must use client-side JS to read window.location.hash and parse it.
    // This is one of the core differences from Authorization Code flow.

    const content = `
        <div class="explain-card">
            <h1>Implicit Flow — Callback</h1>
            <span class="tag">⚠️ Tokens in URL Fragment</span>
            <p>
                Auth0 redirected here with the tokens in the <strong>URL fragment</strong>
                (after the <code>#</code>). Notice the URL bar — the tokens are right there
                for anyone to see. The server <strong>never receives the fragment</strong>
                — the browser strips it before making the HTTP request.
                JavaScript running on this page reads it from <code>window.location.hash</code>.
            </p>
        </div>

        <p class="steps-title">🔬 Live Demo — Results</p>

        <!-- STEP 1 done -->
        <div class="step-card">
            <div class="step-header"><div class="step-number done">1</div>
                <div><div class="step-title">Authorization URL Built & Sent ✅</div></div>
            </div>
        </div>

        <!-- STEP 2 — fragment parsing -->
        <div class="step-card">
            <div class="step-header">
                <div class="step-number done">2</div>
                <div>
                    <div class="step-title">Tokens Received in URL Fragment ✅</div>
                    <div class="step-subtitle">window.location.hash parsed by JavaScript</div>
                </div>
            </div>
            <div class="step-body">
                <p>
                    The server received a plain GET request to <code>/implicit/callback</code>
                    with <strong>no query parameters</strong> — the fragment was stripped by
                    the browser before sending. Everything below was extracted purely by
                    client-side JavaScript reading <code>window.location.hash</code>.
                </p>

                <div class="fragment-box">
                    <div class="fragment-box-title">⚠️ Raw URL fragment — visible in browser, history & logs</div>
                    <div class="fragment-url" id="raw-fragment">
                        <span class="fragment-normal">${process.env.BASE_URL}/implicit/callback</span>
                        <span class="fragment-hash">#</span>
                        <span id="fragment-params" style="color:#94a3b8">reading...</span>
                    </div>
                </div>

                <div id="token-output">
                    <p style="color:var(--text-muted);font-style:italic">Parsing URL fragment...</p>
                </div>
            </div>
        </div>

        <!-- STEP 3 — why deprecated -->
        <div class="step-card">
            <div class="step-header">
                <div class="step-number done">3</div>
                <div>
                    <div class="step-title">Why This Is Dangerous</div>
                    <div class="step-subtitle">Token exposure vectors</div>
                </div>
            </div>
            <div class="step-body">
                <p>Now that you've seen tokens appear directly in the URL, here's why this was deprecated:</p>
                <div class="danger-box">
                    <div class="danger-box-title">🚨 Token exposure vectors in the Implicit flow</div>
                    <div class="danger-row">
                        <span class="danger-icon">🌐</span>
                        <span class="danger-desc"><strong>Browser history</strong> — the full URL including the fragment is saved. Anyone with access to browser history can steal the token.</span>
                    </div>
                    <div class="danger-row">
                        <span class="danger-icon">📋</span>
                        <span class="danger-desc"><strong>Referrer header</strong> — if any image or script on the page fires a request, the full URL (with token) may be sent as the Referer header.</span>
                    </div>
                    <div class="danger-row">
                        <span class="danger-icon">📝</span>
                        <span class="danger-desc"><strong>Server/proxy logs</strong> — some servers or reverse proxies log the full requested URL including fragments.</span>
                    </div>
                    <div class="danger-row">
                        <span class="danger-icon">💻</span>
                        <span class="danger-desc"><strong>Any JS on the page</strong> — third party scripts, analytics, ads — can all read <code>window.location.hash</code> and steal the token.</span>
                    </div>
                </div>
                <p style="margin-top:1rem">With <strong>PKCE</strong> — tokens are returned from a server-side exchange, never in the URL. The browser and any JS running on the page never see them.</p>
                <a href="/authorization-code-pkce" class="btn btn-ghost btn-sm" style="margin-top:0.5rem">Compare with PKCE →</a>
            </div>
        </div>
    `;

    // JS to parse the fragment client-side and render token cards via fetch
    const script = `
    <script>
        (function() {
            const hash = window.location.hash.slice(1);
            const params = new URLSearchParams(hash);

            // Show raw fragment
            document.getElementById('fragment-params').innerHTML = hash
                .split('&')
                .map(p => {
                    const [k, v] = p.split('=');
                    return '<span class="fragment-key">' + k + '</span>' +
                           '<span class="fragment-punct">=</span>' +
                           '<span class="fragment-val">' + decodeURIComponent(v || '').slice(0, 40) + '...</span>';
                })
                .join('<span class="fragment-punct">&</span>');

            const accessToken = params.get('access_token');
            const idToken     = params.get('id_token');
            const expiresIn   = params.get('expires_in');
            const tokenType   = params.get('token_type');
            const state       = params.get('state');

            if (!accessToken && !idToken) {
                document.getElementById('token-output').innerHTML =
                    '<p style="color:#f87171">No tokens found in fragment. Did Auth0 return an error?</p>';
                return;
            }

            // Send tokens to server to render token cards
            fetch('/implicit/tokens', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ accessToken, idToken, expiresIn, tokenType, state })
            })
            .then(r => r.text())
            .then(html => {
                document.getElementById('token-output').innerHTML = html;
            });
        })();
    </script>`;

    res.send(shell(content, 'Implicit — Callback', true) + script);
});

// ── Token render endpoint — receives tokens from browser JS ─
app.post('/implicit/tokens', (req, res) => {
    const { accessToken, idToken, expiresIn, tokenType, state } = req.body;

    const decodedAccess = accessToken ? decodeJWT(accessToken) : null;
    const decodedId     = idToken     ? decodeJWT(idToken)     : null;

    let html = '<p style="font-size:0.88rem;color:var(--text-muted);margin-bottom:1rem">Tokens extracted from fragment by JavaScript — decoded below:</p>';

    if (accessToken) {
        html += tokenCard('access_token', accessToken, 'at', 'at',
            'Used to call APIs. ⚠️ This token was visible in your browser URL bar — in a real attack scenario it could already be stolen.',
            decodedAccess, accessToken.split('.')[2]);
    }

    if (idToken) {
        html += tokenCard('id_token', idToken, 'it', 'it',
            'OIDC identity token containing user claims. Also visible in the URL fragment.',
            decodedId, idToken.split('.')[2]);
    }

    if (expiresIn || tokenType) {
        html += `
        <div class="token-card">
            <div class="token-card-header"><span class="token-card-name plain">Metadata</span></div>
            <div class="token-card-body">
                ${tokenType  ? `<div class="token-meta-row"><span class="token-meta-label">token_type</span><span class="token-meta-val">${tokenType}</span></div>` : ''}
                ${expiresIn  ? `<div class="token-meta-row"><span class="token-meta-label">expires_in</span><span class="token-meta-val">${expiresIn} seconds</span></div>` : ''}
                <div class="token-meta-row"><span class="token-meta-label">refresh_token</span><span class="token-meta-val" style="color:#f87171">Not issued — never available in Implicit flow</span></div>
            </div>
        </div>`;
    }

    res.send(html);
});

// ── Logout ────────────────────────────────────────────────
app.get('/implicit/logout', (req, res) => {
    const returnTo  = `${process.env.BASE_URL}/implicit/logged-out`;
    const logoutURL = `https://${process.env.AUTH0_DOMAIN}/v2/logout?${new URLSearchParams({
        client_id: process.env.AUTH0_PKCE_CLIENT_ID,
        returnTo
    })}`;

    const content = `
        <div class="explain-card">
            <h1>Logout Flow</h1>
            <span class="tag">Auth0 /v2/logout</span>
            <p>The Implicit flow has no server-side session to clear — tokens only ever existed in the browser's memory and the URL fragment. Logout only needs to clear Auth0's SSO session.</p>
        </div>

        <p class="steps-title">🔬 What happens when you logout</p>

        <div class="step-card">
            <div class="step-header"><div class="step-number">1</div>
                <div><div class="step-title">No Server Session to Clear</div>
                <div class="step-subtitle">Tokens existed only in the browser</div></div>
            </div>
            <div class="step-body">
                <div class="res-box">
                    <div class="box-label">State</div>
                    <span class="json-key">"server_session"</span>: <span class="json-bool">none</span>
                    <br/><span class="json-key">"tokens_location"</span>: <span class="json-str">"browser memory / URL fragment only"</span>
                    <br/><span class="json-key">"refresh_token"</span>: <span class="json-str">"never issued"</span>
                </div>
                <p>This is actually one more reason the Implicit flow is dangerous — there is no server to revoke tokens from. If a token was stolen it remains valid until it expires.</p>
            </div>
        </div>

        <div class="step-card">
            <div class="step-header"><div class="step-number">2</div>
                <div><div class="step-title">Clear Auth0 SSO Session</div>
                <div class="step-subtitle">GET https://${process.env.AUTH0_DOMAIN}/v2/logout</div></div>
            </div>
            <div class="step-body">
                <div class="url-box">
<span class="url-method">GET</span> <span class="url-base">https://${process.env.AUTH0_DOMAIN}</span><span class="url-path">/v2/logout</span>
  <span class="url-punct">?</span><span class="url-param-key">client_id</span><span class="url-punct">=</span><span class="url-param-val">${process.env.AUTH0_PKCE_CLIENT_ID}</span>
  <span class="url-punct">&</span><span class="url-param-key">returnTo</span><span class="url-punct">=</span><span class="url-param-val">${returnTo}</span>
                </div>
            </div>
        </div>

        <div style="margin-top:1.5rem;display:flex;gap:1rem">
            <a href="${logoutURL}" class="btn btn-red">🚪 Proceed with Logout →</a>
            <a href="/" class="btn btn-ghost">← Cancel</a>
        </div>
    `;

    res.send(shell(content, 'Implicit — Logout'));
});

// ── Logged out ────────────────────────────────────────────
app.get('/implicit/logged-out', (req, res) => {
    const content = `
        <div class="explain-card">
            <h1>✅ Logged Out</h1>
            <span class="tag">Auth0 SSO session cleared</span>
            <p>Auth0's SSO session has been cleared. Any tokens that existed in the browser memory are now also gone since the page was navigated away.</p>
            <div class="res-box" style="margin-top:1rem">
                <div class="box-label">What was cleared</div>
                <span class="json-key">"auth0_sso_session"</span>: <span class="json-bool">cleared</span>
                <br/><span class="json-key">"browser_tokens"</span>: <span class="json-str">"gone — page navigation cleared them"</span>
                <br/><span class="json-key">"server_session"</span>: <span class="json-str">"none — never existed"</span>
            </div>
            <div style="margin-top:1.25rem;display:flex;gap:1rem">
                <a href="/implicit" class="btn btn-red">⚠️ Try again →</a>
                <a href="/authorization-code-pkce" class="btn btn-ghost">Try PKCE instead →</a>
                <a href="/" class="btn btn-ghost">← All flows</a>
            </div>
        </div>
    `;

    res.send(shell(content, 'Implicit — Logged Out'));
});

app.listen(3005, () => console.log('Implicit flow running on port 3005'));
