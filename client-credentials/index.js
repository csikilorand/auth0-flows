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
    .back-link { text-decoration: none; color: var(--text-muted); font-size: 0.9rem; display: flex; align-items: center; gap: 0.4rem; transition: color 0.2s; }
    .back-link:hover { color: var(--text); }
    .top-center { font-size: 1rem; font-weight: 700; }
    .theme-toggle { background: var(--toggle-bg); border: none; border-radius: 999px; padding: 0.35rem 0.9rem; cursor: pointer; font-size: 0.82rem; font-weight: 600; color: var(--text); transition: opacity 0.2s; }
    .theme-toggle:hover { opacity: 0.8; }

    .page { max-width: 900px; margin: 0 auto; padding: 2rem; }

    .explain-card { background: var(--surface); border: 1px solid var(--border); border-radius: 12px; padding: 2rem; margin-bottom: 2rem; box-shadow: 0 2px 12px var(--shadow); }
    .explain-card h1 { font-size: 1.6rem; font-weight: 700; margin-bottom: 0.5rem; }
    .explain-card p { color: var(--text-muted); line-height: 1.75; margin-bottom: 1rem; }
    .explain-card h3 { font-size: 1rem; font-weight: 700; margin: 1.5rem 0 0.75rem; }
    .tag { display: inline-block; font-size: 0.72rem; padding: 0.2rem 0.6rem; border-radius: 999px; font-weight: 600; background: rgba(5,150,105,0.2); color: #34d399; margin-bottom: 1rem; margin-right: 0.4rem; }
    .tag-note { display: inline-block; font-size: 0.72rem; padding: 0.2rem 0.6rem; border-radius: 999px; font-weight: 600; background: rgba(220,38,38,0.15); color: #f87171; margin-bottom: 1rem; }

    /* Diff table */
    .diff-table { width: 100%; border-collapse: collapse; font-size: 0.83rem; margin-top: 0.75rem; }
    .diff-table th { text-align: left; padding: 0.5rem 0.75rem; color: var(--text-muted); font-weight: 600; border-bottom: 1px solid var(--border); font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.05em; }
    .diff-table td { padding: 0.6rem 0.75rem; border-bottom: 1px solid var(--border); vertical-align: top; }
    .diff-table tr:last-child td { border-bottom: none; }
    .diff-old { color: #f87171; font-family: monospace; font-size: 0.82rem; }
    .diff-new { color: #34d399; font-family: monospace; font-size: 0.82rem; }
    .diff-label { color: var(--text-muted); font-size: 0.82rem; }

    .diagram { background: var(--code-bg); border: 1px solid var(--border); border-radius: 8px; padding: 1.5rem; font-family: monospace; font-size: 0.82rem; color: var(--code-text); line-height: 1.9; overflow-x: auto; margin-top: 1rem; }
    .actor { color: #f8cc61; font-weight: 700; }
    .note  { color: #94a3b8; }
    .diag-step { color: #79c0ff; }
    .highlight { color: #34d399; font-weight: 700; }

    .steps-title { font-size: 1.1rem; font-weight: 700; margin-bottom: 1.25rem; }
    .step-card { background: var(--surface); border: 1px solid var(--border); border-radius: 12px; margin-bottom: 1.25rem; overflow: hidden; box-shadow: 0 2px 8px var(--shadow); }
    .step-header { display: flex; align-items: center; gap: 1rem; padding: 1rem 1.5rem; border-bottom: 1px solid var(--border); background: var(--surface2); }
    .step-number { width: 28px; height: 28px; border-radius: 50%; background: #059669; color: white; font-size: 0.8rem; font-weight: 700; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
    .step-number.done { background: #059669; }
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

    /* No user notice */
    .no-user-box { background: rgba(220,38,38,0.08); border: 1px solid rgba(220,38,38,0.25); border-radius: 10px; padding: 1.25rem; margin: 1rem 0; }
    .no-user-box-title { font-size: 0.78rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: #f87171; margin-bottom: 0.5rem; }
    .no-user-box p { color: var(--text-muted); font-size: 0.85rem; line-height: 1.65; margin: 0; }

    .param-table { width: 100%; border-collapse: collapse; font-size: 0.83rem; margin-top: 0.75rem; }
    .param-table th { text-align: left; padding: 0.5rem 0.75rem; color: var(--text-muted); font-weight: 600; border-bottom: 1px solid var(--border); font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.05em; }
    .param-table td { padding: 0.55rem 0.75rem; border-bottom: 1px solid var(--border); vertical-align: top; }
    .param-table tr:last-child td { border-bottom: none; }
    .param-name { font-family: monospace; color: #79c0ff; font-weight: 600; white-space: nowrap; }
    .param-value { font-family: monospace; color: #a5d6ff; word-break: break-all; }
    .param-desc { color: var(--text-muted); font-size: 0.82rem; }
    .badge-req { display: inline-block; font-size: 0.62rem; padding: 0.1rem 0.35rem; border-radius: 4px; background: rgba(220,38,38,0.15); color: #f87171; font-weight: 700; margin-left: 0.3rem; }

    .btn { display: inline-block; padding: 0.6rem 1.4rem; border-radius: 8px; font-size: 0.88rem; font-weight: 700; cursor: pointer; text-decoration: none; border: none; transition: opacity 0.2s, transform 0.1s; }
    .btn:hover { opacity: 0.88; transform: translateY(-1px); }
    .btn:active { transform: translateY(0); }
    .btn-green { background: #059669; color: white; }
    .btn-sm { padding: 0.3rem 0.75rem; font-size: 0.75rem; border-radius: 6px; }
    .btn-ghost { background: var(--surface2); color: var(--text-muted); border: 1px solid var(--border); }
`;

// ── Shell ─────────────────────────────────────────────────
const shell = (content, title = 'Client Credentials Flow') => `<!DOCTYPE html>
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
        <span class="top-center">⚙️ Client Credentials Flow</span>
        <button class="theme-toggle" onclick="toggleTheme()" id="themeBtn">☀️ Light</button>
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
                <thead>
                    <tr>
                        <th style="color:#f8cc61">Header</th>
                        <th style="color:#79c0ff">Payload</th>
                        <th style="color:#7ee787">Signature</th>
                    </tr>
                </thead>
                <tbody>
                    <tr>
                        <td class="jwt-header-col">
                            <div class="jwt-part-name">Header</div>
                            <div class="jwt-desc">Algorithm &amp; token type</div>
                            <pre>${prettyJSON(decoded.header)}</pre>
                        </td>
                        <td class="jwt-payload-col">
                            <div class="jwt-part-name">Payload</div>
                            <div class="jwt-desc">Claims — notice no user info, only app identity</div>
                            <pre>${prettyJSON(decoded.payload)}</pre>
                        </td>
                        <td class="jwt-sig-col">
                            <div class="jwt-part-name">Signature</div>
                            <div class="jwt-desc">RS256 — signed by Auth0's private key</div>
                            <span style="color:#94a3b8;font-size:0.75rem;word-break:break-all">${signature || 'see raw token'}</span>
                            <br/><br/>
                            <span style="color:#7ee787;font-size:0.72rem">Verified via JWKS:</span><br/>
                            <span style="color:#94a3b8;font-size:0.72rem">/.well-known/jwks.json</span>
                        </td>
                    </tr>
                </tbody>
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
app.get('/client-credentials', (req, res) => {
    const requestBody = {
        grant_type:    'client_credentials',
        client_id:     process.env.AUTH0_M2M_CLIENT_ID,
        client_secret: '██████████████████',
        audience:      process.env.AUTH0_M2M_AUDIENCE,
    };

    const content = `
        <div class="explain-card">
            <h1>Client Credentials Flow</h1>
            <span class="tag">RFC 6749 — Section 4.4</span>
            <span class="tag-note">No user involved</span>

            <p>
                The Client Credentials flow is for <strong>machine-to-machine (M2M)</strong> communication.
                There is no user, no browser redirect, no login page. Your application authenticates
                <strong>as itself</strong> directly against Auth0's token endpoint using only
                its <code>client_id</code> and <code>client_secret</code>.
            </p>

            <p>
                This is the simplest OAuth flow — a single POST request returns an access token immediately.
                Use it when one service needs to call another service's API, with no human in the loop.
            </p>

            <h3>How it differs from other flows</h3>
            <table class="diff-table">
                <thead><tr><th>Aspect</th><th>Authorization Code / PKCE</th><th>Client Credentials</th></tr></thead>
                <tbody>
                    <tr><td class="diff-label">User involved</td><td class="diff-old">✅ Yes — user logs in</td><td class="diff-new">❌ No — app authenticates itself</td></tr>
                    <tr><td class="diff-label">Browser redirect</td><td class="diff-old">✅ Required</td><td class="diff-new">❌ None — direct API call</td></tr>
                    <tr><td class="diff-label">Tokens returned</td><td class="diff-old">access_token + id_token</td><td class="diff-new">access_token only</td></tr>
                    <tr><td class="diff-label">id_token</td><td class="diff-old">✅ Contains user identity</td><td class="diff-new">❌ Not issued — no user</td></tr>
                    <tr><td class="diff-label">refresh_token</td><td class="diff-old">✅ With offline_access</td><td class="diff-new">❌ Not needed — just request a new token</td></tr>
                    <tr><td class="diff-label">Auth0 app type</td><td class="diff-old">Regular Web App / SPA</td><td class="diff-new">Machine to Machine</td></tr>
                </tbody>
            </table>

            <h3>Flow diagram</h3>
            <div class="diagram">
<span class="actor">Your Service</span>                              <span class="actor">Auth0</span>
   │                                              │
   │  <span class="highlight">Step 1</span> POST /oauth/token                         │
   │  <span class="note">grant_type=client_credentials</span>                │
   │  <span class="note">client_id + client_secret + audience</span>         │
   │─────────────────────────────────────────────>│
   │                                              │
   │  <span class="highlight">Step 2</span> access_token returned                   │
   │<─────────────────────────────────────────────│
   │                                              │
   │  <span class="highlight">Step 3</span> Call your API with access_token         │
   │──────────────────────> <span class="actor">Target API</span>             │
   │                                              │
   │  <span class="note">No browser. No user. No redirect. Just tokens.</span>  │
            </div>
        </div>

        <p class="steps-title">🔬 Live Demo — Single Step</p>

        <div class="no-user-box">
            <div class="no-user-box-title">⚠️ No user in this flow</div>
            <p>Unlike other flows there is no login page, no redirect, and no <code>id_token</code>. The access token payload will contain your app's identity (<code>sub</code> = your client_id), not a user's identity. Scopes are granted by API permissions, not user consent.</p>
        </div>

        <!-- STEP 1 -->
        <div class="step-card">
            <div class="step-header">
                <div class="step-number">1</div>
                <div>
                    <div class="step-title">Request an Access Token</div>
                    <div class="step-subtitle">POST https://${process.env.AUTH0_DOMAIN}/oauth/token</div>
                </div>
            </div>
            <div class="step-body">
                <p>
                    One single POST request directly to Auth0's token endpoint — no authorize URL,
                    no redirect, no user interaction. Your app sends its credentials and the
                    <code>audience</code> it wants to access.
                </p>

                <table class="param-table">
                    <thead><tr><th>Body Parameter</th><th>Value</th><th>Purpose</th></tr></thead>
                    <tbody>
                        <tr>
                            <td><span class="param-name">grant_type</span><span class="badge-req">required</span></td>
                            <td><span class="param-value">client_credentials</span></td>
                            <td class="param-desc">Identifies this as the M2M flow</td>
                        </tr>
                        <tr>
                            <td><span class="param-name">client_id</span><span class="badge-req">required</span></td>
                            <td><span class="param-value">${process.env.AUTH0_M2M_CLIENT_ID}</span></td>
                            <td class="param-desc">Your M2M app's client ID — its identity</td>
                        </tr>
                        <tr>
                            <td><span class="param-name">client_secret</span><span class="badge-req">required</span></td>
                            <td><span class="param-value">████████████████████</span></td>
                            <td class="param-desc">Your M2M app's secret — proves the request is genuine</td>
                        </tr>
                        <tr>
                            <td><span class="param-name">audience</span><span class="badge-req">required</span></td>
                            <td><span class="param-value">${process.env.AUTH0_M2M_AUDIENCE}</span></td>
                            <td class="param-desc">The API identifier this token will be used to access. Without this, Auth0 won't know what resource to authorize.</td>
                        </tr>
                    </tbody>
                </table>

                <div class="req-box">
                    <div class="box-label">→ Request your server will send</div>
<span class="url-method">POST</span> https://${process.env.AUTH0_DOMAIN}/oauth/token
Content-Type: application/json

${prettyJSON(requestBody)}
                </div>

                <a href="/client-credentials/token" class="btn btn-green">⚙️ Request Token →</a>
            </div>
        </div>

        <!-- STEP 2 placeholder -->
        <div class="step-card">
            <div class="step-header">
                <div class="step-number" style="background:#334155">2</div>
                <div>
                    <div class="step-title">Token Received & Decoded</div>
                    <div class="step-subtitle">Complete Step 1 first</div>
                </div>
            </div>
            <div class="step-body">
                <p>After clicking the button above your server calls Auth0 directly and the token will appear here — decoded to show the app identity claims in the payload instead of user claims.</p>
            </div>
        </div>
    `;

    res.send(shell(content));
});

// ── Token request ─────────────────────────────────────────
app.get('/client-credentials/token', async (req, res) => {
    const requestBody = {
        grant_type:    'client_credentials',
        client_id:     process.env.AUTH0_M2M_CLIENT_ID,
        client_secret: process.env.AUTH0_M2M_CLIENT_SECRET,
        audience:      process.env.AUTH0_M2M_AUDIENCE,
    };

    let tokenResponse = null;
    let tokenError    = null;

    try {
        const response = await fetch(`https://${process.env.AUTH0_DOMAIN}/oauth/token`, {
            method:  'POST',
            headers: { 'Content-Type': 'application/json' },
            body:    JSON.stringify(requestBody),
        });
        tokenResponse = await response.json();
    } catch (e) {
        tokenError = e.message;
    }

    const decoded = tokenResponse?.access_token ? decodeJWT(tokenResponse.access_token) : null;
    const displayBody = { ...requestBody, client_secret: '██████████████████' };

    const content = `
        <div class="explain-card">
            <h1>Client Credentials Flow</h1>
            <span class="tag">RFC 6749 — Section 4.4</span>
            <span class="tag-note">No user involved</span>
            <p>Token retrieved successfully. Notice the payload — the <code>sub</code> claim is your <strong>client_id</strong>, not a user's ID. There is no <code>email</code>, no <code>name</code>, no user claims at all.</p>
            <a href="/client-credentials" class="btn btn-ghost btn-sm">← Request a new token</a>
        </div>

        <p class="steps-title">🔬 Live Demo — Results</p>

        <!-- STEP 1 done -->
        <div class="step-card">
            <div class="step-header">
                <div class="step-number done">1</div>
                <div>
                    <div class="step-title">Token Requested ✅</div>
                    <div class="step-subtitle">POST https://${process.env.AUTH0_DOMAIN}/oauth/token</div>
                </div>
            </div>
            <div class="step-body">
                <p>Your server sent this request directly to Auth0 — no browser redirect involved:</p>

                <div class="req-box">
                    <div class="box-label">→ Request sent</div>
<span class="url-method">POST</span> https://${process.env.AUTH0_DOMAIN}/oauth/token
Content-Type: application/json

${prettyJSON(displayBody)}
                </div>

                ${tokenError ? `
                <div class="res-box" style="border-color:#dc2626">
                    <div class="box-label" style="color:#f87171">❌ Error</div>
                    ${tokenError}
                </div>` : ''}

                ${tokenResponse ? `
                <div class="res-box">
                    <div class="box-label">← Response from Auth0</div>
${prettyJSON({ ...tokenResponse, access_token: tokenResponse.access_token?.slice(0,20) + '...' })}
                </div>` : ''}
            </div>
        </div>

        <!-- STEP 2 — token + decode -->
        <div class="step-card">
            <div class="step-header">
                <div class="step-number done">2</div>
                <div>
                    <div class="step-title">Access Token Decoded</div>
                    <div class="step-subtitle">No id_token · No refresh_token · App identity only</div>
                </div>
            </div>
            <div class="step-body">
                <div class="no-user-box" style="margin-bottom:1rem">
                    <div class="no-user-box-title">🔍 What to look for in the payload</div>
                    <p>The <code>sub</code> claim will be your <strong>M2M client_id</strong> — not a user ID. There is no <code>email</code>, no <code>name</code>, no <code>picture</code>. The <code>gty</code> claim will say <code>client-credentials</code>, confirming the grant type used.</p>
                </div>

                ${tokenResponse?.access_token ? tokenCard(
                    'access_token',
                    tokenResponse.access_token,
                    'at', 'at',
                    'The only token returned in this flow. Pass as Bearer token to call your target API. The payload contains app identity, not user identity.',
                    decoded,
                    tokenResponse.access_token.split('.')[2]
                ) : ''}

                ${tokenResponse?.expires_in || tokenResponse?.token_type ? `
                <div class="token-card">
                    <div class="token-card-header"><span class="token-card-name plain">Metadata</span></div>
                    <div class="token-card-body">
                        ${tokenResponse?.token_type ? `<div class="token-meta-row"><span class="token-meta-label">token_type</span><span class="token-meta-val">${tokenResponse.token_type}</span></div>` : ''}
                        ${tokenResponse?.expires_in ? `<div class="token-meta-row"><span class="token-meta-label">expires_in</span><span class="token-meta-val">${tokenResponse.expires_in} seconds (${Math.round(tokenResponse.expires_in / 3600)}h)</span></div>` : ''}
                        <div class="token-meta-row"><span class="token-meta-label">id_token</span><span class="token-meta-val" style="color:#f87171">Not issued — no user in this flow</span></div>
                        <div class="token-meta-row"><span class="token-meta-label">refresh_token</span><span class="token-meta-val" style="color:#f87171">Not issued — just request a new token when needed</span></div>
                    </div>
                </div>` : ''}
            </div>
        </div>
    `;

    res.send(shell(content, 'Client Credentials — Results'));
});

app.listen(3003, () => console.log('Client Credentials flow running on port 3003'));
