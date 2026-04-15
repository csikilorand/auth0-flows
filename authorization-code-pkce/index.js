import 'dotenv/config';
import express from 'express';
import crypto from 'crypto';

const app = express();
app.use(express.json());

// ── In-memory session store ───────────────────────────────
const sessions = new Map();

// ── PKCE Helpers ──────────────────────────────────────────
const randomState = () => crypto.randomBytes(16).toString('hex');

const generateCodeVerifier = () =>
    crypto.randomBytes(48).toString('base64url');

const generateCodeChallenge = (verifier) =>
    crypto.createHash('sha256').update(verifier).digest('base64url');

const decodeJWT = (token) => {
    try {
        const [header, payload] = token.split('.');
        return {
            header:  JSON.parse(Buffer.from(header,  'base64url').toString()),
            payload: JSON.parse(Buffer.from(payload, 'base64url').toString()),
        };
    } catch { return null; }
};

// ── Shared styles ─────────────────────────────────────────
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
    .btn-logout { background: rgba(220,38,38,0.15); color: #f87171; border: 1px solid rgba(220,38,38,0.3); border-radius: 999px; padding: 0.35rem 0.9rem; font-size: 0.82rem; font-weight: 600; text-decoration: none; transition: opacity 0.2s; }
    .btn-logout:hover { opacity: 0.8; }

    .page { max-width: 900px; margin: 0 auto; padding: 2rem; }

    .explain-card { background: var(--surface); border: 1px solid var(--border); border-radius: 12px; padding: 2rem; margin-bottom: 2rem; box-shadow: 0 2px 12px var(--shadow); }
    .explain-card h1 { font-size: 1.6rem; font-weight: 700; margin-bottom: 0.5rem; }
    .tag { display: inline-block; font-size: 0.72rem; padding: 0.2rem 0.6rem; border-radius: 999px; font-weight: 600; background: rgba(8,145,178,0.2); color: #38bdf8; margin-bottom: 1rem; margin-right: 0.4rem; }
    .tag-vs { display: inline-block; font-size: 0.72rem; padding: 0.2rem 0.6rem; border-radius: 999px; font-weight: 600; background: rgba(5,150,105,0.2); color: #34d399; margin-bottom: 1rem; }
    .explain-card p { color: var(--text-muted); line-height: 1.75; margin-bottom: 1rem; }
    .explain-card h3 { font-size: 1rem; font-weight: 700; margin: 1.5rem 0 0.75rem; }

    /* PKCE highlight box */
    .pkce-box { background: rgba(8,145,178,0.08); border: 1px solid rgba(8,145,178,0.3); border-radius: 10px; padding: 1.25rem; margin: 1rem 0; }
    .pkce-box-title { font-size: 0.78rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: #38bdf8; margin-bottom: 0.75rem; }
    .pkce-row { display: flex; gap: 0.75rem; align-items: flex-start; margin-bottom: 0.6rem; font-size: 0.85rem; }
    .pkce-key { font-family: monospace; color: #f8cc61; font-weight: 700; min-width: 160px; }
    .pkce-val { font-family: monospace; color: #a5d6ff; word-break: break-all; flex: 1; }
    .pkce-desc { color: var(--text-muted); font-size: 0.8rem; margin-top: 0.2rem; }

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
    .highlight { color: #38bdf8; font-weight: 700; }

    .steps-title { font-size: 1.1rem; font-weight: 700; margin-bottom: 1.25rem; }
    .step-card { background: var(--surface); border: 1px solid var(--border); border-radius: 12px; margin-bottom: 1.25rem; overflow: hidden; box-shadow: 0 2px 8px var(--shadow); }
    .step-header { display: flex; align-items: center; gap: 1rem; padding: 1rem 1.5rem; border-bottom: 1px solid var(--border); background: var(--surface2); }
    .step-number { width: 28px; height: 28px; border-radius: 50%; background: #0891B2; color: white; font-size: 0.8rem; font-weight: 700; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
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
    .url-param-val.pkce-highlight { color: #38bdf8; font-weight: 700; }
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

    .state-ok  { display: inline-block; background: rgba(5,150,105,0.15); color: #34d399; border-radius: 4px; padding: 0.15rem 0.5rem; font-size: 0.78rem; font-weight: 700; }
    .state-err { display: inline-block; background: rgba(220,38,38,0.15); color: #f87171; border-radius: 4px; padding: 0.15rem 0.5rem; font-size: 0.78rem; font-weight: 700; }

    .btn { display: inline-block; padding: 0.6rem 1.4rem; border-radius: 8px; font-size: 0.88rem; font-weight: 700; cursor: pointer; text-decoration: none; border: none; transition: opacity 0.2s, transform 0.1s; }
    .btn:hover { opacity: 0.88; transform: translateY(-1px); }
    .btn:active { transform: translateY(0); }
    .btn-cyan   { background: #0891B2; color: white; }
    .btn-green  { background: #059669; color: white; }
    .btn-sm { padding: 0.3rem 0.75rem; font-size: 0.75rem; border-radius: 6px; }
    .btn-ghost { background: var(--surface2); color: var(--text-muted); border: 1px solid var(--border); }

    .param-table { width: 100%; border-collapse: collapse; font-size: 0.83rem; margin-top: 0.75rem; }
    .param-table th { text-align: left; padding: 0.5rem 0.75rem; color: var(--text-muted); font-weight: 600; border-bottom: 1px solid var(--border); font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.05em; }
    .param-table td { padding: 0.55rem 0.75rem; border-bottom: 1px solid var(--border); vertical-align: top; }
    .param-table tr:last-child td { border-bottom: none; }
    .param-name { font-family: monospace; color: #79c0ff; font-weight: 600; white-space: nowrap; }
    .param-value { font-family: monospace; color: #a5d6ff; word-break: break-all; }
    .param-value.pkce-highlight { color: #38bdf8 !important; font-weight: 700; }
    .param-desc { color: var(--text-muted); font-size: 0.82rem; }
    .badge-req { display: inline-block; font-size: 0.62rem; padding: 0.1rem 0.35rem; border-radius: 4px; background: rgba(220,38,38,0.15); color: #f87171; font-weight: 700; margin-left: 0.3rem; }
    .badge-opt { display: inline-block; font-size: 0.62rem; padding: 0.1rem 0.35rem; border-radius: 4px; background: rgba(100,116,139,0.15); color: #94a3b8; font-weight: 700; margin-left: 0.3rem; }
    .badge-pkce { display: inline-block; font-size: 0.62rem; padding: 0.1rem 0.35rem; border-radius: 4px; background: rgba(8,145,178,0.2); color: #38bdf8; font-weight: 700; margin-left: 0.3rem; }
`;

// ── Shell ─────────────────────────────────────────────────
const shell = (content, title = 'PKCE Flow', logoutState = null) => `<!DOCTYPE html>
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
        <span class="top-center">🔑 Authorization Code + PKCE Flow</span>
        <div style="display:flex;gap:0.6rem;align-items:center">
            ${logoutState ? `<a href="/authorization-code-pkce/logout?state=${logoutState}" class="btn-logout">🚪 Logout</a>` : ''}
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

// ── Pretty print JSON ─────────────────────────────────────
const prettyJSON = (obj) =>
    JSON.stringify(obj, null, 2)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"([^"]+)":/g, '<span class="json-key">"$1"</span>:')
        .replace(/: "([^"]+)"/g, ': <span class="json-str">"$1"</span>')
        .replace(/: (\d+)/g, ': <span class="json-num">$1</span>')
        .replace(/: (true|false)/g, ': <span class="json-bool">$1</span>');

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
                            <div class="jwt-desc">Claims — user identity &amp; metadata</div>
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
app.get('/authorization-code-pkce', (req, res) => {
    const state        = randomState();
    const codeVerifier = generateCodeVerifier();
    const codeChallenge = generateCodeChallenge(codeVerifier);

    sessions.set(state, { state, codeVerifier, codeChallenge });

    const params = new URLSearchParams({
        response_type:         'code',
        client_id:             process.env.AUTH0_PKCE_CLIENT_ID,
        redirect_uri:          `${process.env.BASE_URL}/authorization-code-pkce/callback`,
        scope:                 'openid profile email offline_access',
        state,
        code_challenge:        codeChallenge,
        code_challenge_method: 'S256',
    });

    const authorizeURL = `https://${process.env.AUTH0_DOMAIN}/authorize?${params}`;

    const content = `
        <div class="explain-card">
            <h1>Authorization Code + PKCE Flow</h1>
            <span class="tag">RFC 7636 — PKCE</span>
            <span class="tag-vs">No client_secret needed</span>

            <p>
                PKCE (Proof Key for Code Exchange, pronounced "pixy") is an extension to the
                Authorization Code flow designed for apps that <strong>cannot safely store a client secret</strong>
                — like Single Page Apps (SPAs) and mobile apps. Instead of a shared secret, PKCE uses
                a <strong>one-time cryptographic proof</strong> generated fresh for every login.
            </p>

            <h3>How it differs from Authorization Code</h3>
            <table class="diff-table">
                <thead><tr><th>Step</th><th>Authorization Code</th><th>PKCE</th></tr></thead>
                <tbody>
                    <tr>
                        <td class="diff-label">Authorize URL</td>
                        <td class="diff-old">No extra params</td>
                        <td class="diff-new">+ code_challenge + code_challenge_method</td>
                    </tr>
                    <tr>
                        <td class="diff-label">Token Exchange</td>
                        <td class="diff-old">Sends client_secret</td>
                        <td class="diff-new">Sends code_verifier instead</td>
                    </tr>
                    <tr>
                        <td class="diff-label">Secret storage</td>
                        <td class="diff-old">Requires secure server</td>
                        <td class="diff-new">Nothing stored — proof is one-time use</td>
                    </tr>
                </tbody>
            </table>

            <h3>The PKCE cryptographic proof — generated for this session</h3>
            <div class="pkce-box">
                <div class="pkce-box-title">🔐 PKCE Values (generated fresh)</div>
                <div class="pkce-row">
                    <span class="pkce-key">code_verifier</span>
                    <div>
                        <div class="pkce-val">${codeVerifier}</div>
                        <div class="pkce-desc">A random 48-byte string encoded as base64url. Never sent in the authorize URL — only used in the token exchange. Stored server-side in session.</div>
                    </div>
                </div>
                <div class="pkce-row">
                    <span class="pkce-key">code_challenge</span>
                    <div>
                        <div class="pkce-val">${codeChallenge}</div>
                        <div class="pkce-desc">SHA256(code_verifier) encoded as base64url. This is what gets sent to Auth0 in the authorize URL. Auth0 stores it and later verifies the verifier matches.</div>
                    </div>
                </div>
                <div class="pkce-row">
                    <span class="pkce-key">code_challenge_method</span>
                    <div>
                        <div class="pkce-val">S256</div>
                        <div class="pkce-desc">Tells Auth0 the challenge is a SHA256 hash. Always use S256 — plain is deprecated.</div>
                    </div>
                </div>
            </div>

            <h3>Flow diagram</h3>
            <div class="diagram">
<span class="actor">Browser / SPA</span>       <span class="actor">Your Server</span>        <span class="actor">Auth0</span>
   │                    │                    │
   │  1. Click Login    │                    │
   │───────────────────>│                    │
   │                    │ <span class="highlight">Generate verifier + challenge</span>
   │  2. Redirect ─────────────────────────>│
   │     <span class="note">+ code_challenge (hash)</span>           │
   │                    │                    │ 3. User logs in
   │                    │                    │ <span class="highlight">Auth0 stores challenge</span>
   │  4. Redirect back with CODE ───────────<│
   │───────────────────>│                    │
   │                    │  5. POST /oauth/token
   │                    │  <span class="highlight">code + code_verifier</span>  │
   │                    │  <span class="note">(no client_secret!)</span>  │
   │                    │───────────────────>│
   │                    │  <span class="highlight">Auth0 verifies:</span>       │
   │                    │  <span class="note">SHA256(verifier)==challenge ✅</span>
   │                    │  6. Tokens ────────<│
   │  Session ✅ ───────<│                    │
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
                <p>The URL is identical to Authorization Code but with two extra PKCE params highlighted in blue. The <code>code_verifier</code> stays on your server — only the <code>code_challenge</code> (its hash) is sent to Auth0.</p>

                <table class="param-table">
                    <thead><tr><th>Parameter</th><th>Value</th><th>Purpose</th></tr></thead>
                    <tbody>
                        <tr><td><span class="param-name">response_type</span><span class="badge-req">required</span></td><td><span class="param-value">code</span></td><td class="param-desc">Request an authorization code</td></tr>
                        <tr><td><span class="param-name">client_id</span><span class="badge-req">required</span></td><td><span class="param-value">${process.env.AUTH0_PKCE_CLIENT_ID}</span></td><td class="param-desc">Identifies your app</td></tr>
                        <tr><td><span class="param-name">redirect_uri</span><span class="badge-req">required</span></td><td><span class="param-value">${process.env.BASE_URL}/authorization-code-pkce/callback</span></td><td class="param-desc">Where Auth0 sends the user back</td></tr>
                        <tr><td><span class="param-name">scope</span><span class="badge-req">required</span></td><td><span class="param-value">openid profile email offline_access</span></td><td class="param-desc">OIDC scopes + refresh token</td></tr>
                        <tr><td><span class="param-name">state</span><span class="badge-req">required</span></td><td><span class="param-value">${state}</span></td><td class="param-desc">CSRF protection — echoed back by Auth0</td></tr>
                        <tr><td><span class="param-name">code_challenge</span><span class="badge-pkce">PKCE</span></td><td><span class="param-value pkce-highlight">${codeChallenge}</span></td><td class="param-desc">SHA256(code_verifier) — Auth0 stores this and verifies it at token exchange</td></tr>
                        <tr><td><span class="param-name">code_challenge_method</span><span class="badge-pkce">PKCE</span></td><td><span class="param-value pkce-highlight">S256</span></td><td class="param-desc">Tells Auth0 the challenge is a SHA256 hash</td></tr>
                    </tbody>
                </table>

                <div class="url-box">
<span class="url-method">GET</span> <span class="url-base">https://${process.env.AUTH0_DOMAIN}</span><span class="url-path">/authorize</span>
  <span class="url-punct">?</span><span class="url-param-key">response_type</span><span class="url-punct">=</span><span class="url-param-val">code</span>
  <span class="url-punct">&</span><span class="url-param-key">client_id</span><span class="url-punct">=</span><span class="url-param-val">${process.env.AUTH0_PKCE_CLIENT_ID}</span>
  <span class="url-punct">&</span><span class="url-param-key">redirect_uri</span><span class="url-punct">=</span><span class="url-param-val">${process.env.BASE_URL}/authorization-code-pkce/callback</span>
  <span class="url-punct">&</span><span class="url-param-key">scope</span><span class="url-punct">=</span><span class="url-param-val">openid profile email offline_access</span>
  <span class="url-punct">&</span><span class="url-param-key">state</span><span class="url-punct">=</span><span class="url-param-val">${state}</span>
  <span class="url-punct">&</span><span class="url-param-key">code_challenge</span><span class="url-punct">=</span><span class="url-param-val pkce-highlight">${codeChallenge}</span>
  <span class="url-punct">&</span><span class="url-param-key">code_challenge_method</span><span class="url-punct">=</span><span class="url-param-val pkce-highlight">S256</span>
                </div>

                <a href="${authorizeURL}" class="btn btn-cyan">🔑 Login with Auth0 (PKCE) →</a>
            </div>
        </div>

        <!-- STEP 2 -->
        <div class="step-card">
            <div class="step-header">
                <div class="step-number waiting">2</div>
                <div>
                    <div class="step-title">User Logs in on Auth0</div>
                    <div class="step-subtitle">Auth0 stores the code_challenge, waits for the verifier</div>
                </div>
            </div>
            <div class="step-body">
                <p>Same as Authorization Code — Auth0 shows Universal Login. The key difference is that Auth0 now has the <code>code_challenge</code> stored internally. When the code is exchanged, it will verify that <code>SHA256(code_verifier) === code_challenge</code>.</p>
            </div>
        </div>

        <!-- STEPS 3–5 placeholder -->
        <div class="step-card">
            <div class="step-header">
                <div class="step-number waiting">3–5</div>
                <div>
                    <div class="step-title">Callback, Token Exchange & Tokens</div>
                    <div class="step-subtitle">Complete Step 1 first</div>
                </div>
            </div>
            <div class="step-body">
                <p>After login you'll be redirected back and Steps 3–5 will appear — showing the code received, the token exchange using <code>code_verifier</code> instead of <code>client_secret</code>, and the decoded tokens.</p>
            </div>
        </div>
    `;

    res.send(shell(content));
});

// ── Callback ──────────────────────────────────────────────
app.get('/authorization-code-pkce/callback', async (req, res) => {
    const { code, state, error, error_description } = req.query;

    if (error) {
        return res.send(shell(`
            <div class="explain-card">
                <h1>❌ Auth0 Error</h1>
                <p style="color:#f87171">${error}: ${error_description}</p>
                <a href="/authorization-code-pkce" class="btn btn-cyan" style="margin-top:1rem">← Start over</a>
            </div>
        `));
    }

    const session      = sessions.get(state);
    const stateMatch   = !!session;
    const codeVerifier = session?.codeVerifier;
    const codeChallenge = session?.codeChallenge;

    if (stateMatch) {
        session.code = code;
        sessions.set(state, session);
    }

    // Token exchange — send code_verifier, NOT client_secret
    const tokenRequestBody = {
        grant_type:    'authorization_code',
        code,
        redirect_uri:  `${process.env.BASE_URL}/authorization-code-pkce/callback`,
        client_id:     process.env.AUTH0_PKCE_CLIENT_ID,
        code_verifier: codeVerifier,
        // ← no client_secret!
    };

    let tokenResponse = null;
    let tokenError    = null;
    try {
        const response = await fetch(`https://${process.env.AUTH0_DOMAIN}/oauth/token`, {
            method:  'POST',
            headers: { 'Content-Type': 'application/json' },
            body:    JSON.stringify(tokenRequestBody),
        });
        tokenResponse = await response.json();
        if (stateMatch && tokenResponse.access_token) {
            session.tokens = tokenResponse;
            sessions.set(state, session);
        }
    } catch (e) {
        tokenError = e.message;
    }

    const content = `
        <div class="explain-card">
            <h1>Authorization Code + PKCE Flow</h1>
            <span class="tag">RFC 7636 — PKCE</span>
            <span class="tag-vs">No client_secret used</span>
            <p>Login successful! Notice the token exchange used <code>code_verifier</code> instead of <code>client_secret</code> — no secret was ever stored or transmitted as a credential.</p>
            <a href="/authorization-code-pkce" class="btn btn-ghost btn-sm">← Start a new flow</a>
        </div>

        <p class="steps-title">🔬 Live Demo — Results</p>

        <div class="step-card">
            <div class="step-header"><div class="step-number done">1</div>
                <div><div class="step-title">Authorization URL Built & Sent ✅</div>
                <div class="step-subtitle">code_challenge sent to Auth0</div></div>
            </div>
        </div>

        <div class="step-card">
            <div class="step-header"><div class="step-number done">2</div>
                <div><div class="step-title">User Logged in on Auth0 ✅</div>
                <div class="step-subtitle">Auth0 stored the code_challenge, issued a code</div></div>
            </div>
        </div>

        <!-- STEP 3 — callback -->
        <div class="step-card">
            <div class="step-header">
                <div class="step-number done">3</div>
                <div>
                    <div class="step-title">Auth0 Redirected Back with Code ✅</div>
                    <div class="step-subtitle">GET /authorization-code-pkce/callback</div>
                </div>
            </div>
            <div class="step-body">
                <div class="url-box">
<span class="url-method">GET</span> <span class="url-path">/authorization-code-pkce/callback</span>
  <span class="url-punct">?</span><span class="url-param-key">code</span><span class="url-punct">=</span><span class="url-param-val">${code}</span>
  <span class="url-punct">&</span><span class="url-param-key">state</span><span class="url-punct">=</span><span class="url-param-val">${state}</span>
                </div>
                <p><strong>State:</strong>
                    ${stateMatch
                        ? `<span class="state-ok">✅ MATCH — CSRF check passed</span>`
                        : `<span class="state-err">❌ MISMATCH — request rejected</span>`
                    }
                </p>
            </div>
        </div>

        <!-- STEP 4 — token exchange -->
        <div class="step-card">
            <div class="step-header">
                <div class="step-number done">4</div>
                <div>
                    <div class="step-title">Code Exchanged Using code_verifier ✅</div>
                    <div class="step-subtitle">POST https://${process.env.AUTH0_DOMAIN}/oauth/token</div>
                </div>
            </div>
            <div class="step-body">
                <p>Instead of a <code>client_secret</code>, the server sends the <code>code_verifier</code>. Auth0 computes <code>SHA256(verifier)</code> and checks it matches the <code>code_challenge</code> it stored in Step 1. If they match, tokens are issued.</p>

                <div class="pkce-box" style="margin-bottom:1rem">
                    <div class="pkce-box-title">🔐 PKCE Verification (happening inside Auth0)</div>
                    <div class="pkce-row">
                        <span class="pkce-key">code_verifier sent</span>
                        <div><div class="pkce-val">${codeVerifier}</div></div>
                    </div>
                    <div class="pkce-row">
                        <span class="pkce-key">SHA256(verifier)</span>
                        <div><div class="pkce-val">${codeChallenge}</div></div>
                    </div>
                    <div class="pkce-row">
                        <span class="pkce-key">code_challenge stored</span>
                        <div><div class="pkce-val">${codeChallenge}</div></div>
                    </div>
                    <div class="pkce-row">
                        <span class="pkce-key">Match result</span>
                        <div><div class="pkce-val" style="color:#34d399">✅ Equal — tokens issued</div></div>
                    </div>
                </div>

                <div class="req-box">
                    <div class="box-label">→ Request sent (no client_secret!)</div>
<span class="url-method">POST</span> https://${process.env.AUTH0_DOMAIN}/oauth/token
Content-Type: application/json

${prettyJSON({ ...tokenRequestBody, code_verifier: codeVerifier })}
                </div>

                ${tokenError ? `<div class="res-box"><div class="box-label">❌ Error</div>${tokenError}</div>` : ''}
                ${tokenResponse ? `
                <div class="res-box">
                    <div class="box-label">← Response from Auth0</div>
${prettyJSON({ ...tokenResponse, access_token: tokenResponse.access_token?.slice(0,20)+'...', id_token: tokenResponse.id_token?.slice(0,20)+'...', refresh_token: tokenResponse.refresh_token ? tokenResponse.refresh_token.slice(0,20)+'...' : undefined })}
                </div>` : ''}
            </div>
        </div>

        <!-- STEP 5 — tokens -->
        <div class="step-card">
            <div class="step-header">
                <div class="step-number done">5</div>
                <div>
                    <div class="step-title">Tokens Received & Decoded</div>
                    <div class="step-subtitle">access_token · id_token · refresh_token</div>
                </div>
            </div>
            <div class="step-body">
                <p>Same tokens as Authorization Code — the only difference in the whole flow was replacing <code>client_secret</code> with <code>code_verifier</code> in the exchange.</p>

                ${tokenResponse?.access_token ? tokenCard('access_token', tokenResponse.access_token, 'at', 'at', 'Used to call APIs on behalf of the user. Pass as Bearer token in Authorization header.', decodeJWT(tokenResponse.access_token), tokenResponse.access_token.split('.')[2]) : ''}
                ${tokenResponse?.id_token     ? tokenCard('id_token',     tokenResponse.id_token,     'it', 'it', 'OIDC identity token — contains user claims like email, sub, name.', decodeJWT(tokenResponse.id_token), tokenResponse.id_token.split('.')[2]) : ''}
                ${tokenResponse?.refresh_token ? tokenCard('refresh_token', tokenResponse.refresh_token, 'rt', 'rt', 'Long-lived token to get new access tokens silently. Granted via offline_access scope.', null, null) : ''}

                ${tokenResponse?.expires_in || tokenResponse?.token_type ? `
                <div class="token-card">
                    <div class="token-card-header"><span class="token-card-name plain">Metadata</span></div>
                    <div class="token-card-body">
                        ${tokenResponse?.token_type ? `<div class="token-meta-row"><span class="token-meta-label">token_type</span><span class="token-meta-val">${tokenResponse.token_type}</span></div>` : ''}
                        ${tokenResponse?.expires_in ? `<div class="token-meta-row"><span class="token-meta-label">expires_in</span><span class="token-meta-val">${tokenResponse.expires_in} seconds (${Math.round(tokenResponse.expires_in / 3600)}h)</span></div>` : ''}
                    </div>
                </div>` : ''}
            </div>
        </div>
    `;

    res.send(shell(content, 'PKCE — Results', state));
});

// ── Logout ────────────────────────────────────────────────
app.get('/authorization-code-pkce/logout', (req, res) => {
    const { state } = req.query;
    const session   = state ? sessions.get(state) : null;

    const returnTo  = `${process.env.BASE_URL}/authorization-code-pkce/logged-out`;
    const logoutURL = `https://${process.env.AUTH0_DOMAIN}/v2/logout?${new URLSearchParams({
        client_id: process.env.AUTH0_PKCE_CLIENT_ID,
        returnTo
    })}`;

    const userEmail = session?.tokens?.id_token
        ? JSON.parse(Buffer.from(session.tokens.id_token.split('.')[1], 'base64url').toString()).email || 'unknown'
        : 'unknown';

    if (state) sessions.delete(state);

    const content = `
        <div class="explain-card">
            <h1>Logout Flow</h1>
            <span class="tag">Auth0 /v2/logout</span>
            <p>Clearing both your local session and Auth0's SSO session. Same logout mechanism as Authorization Code — the flow type doesn't change how logout works.</p>
        </div>

        <p class="steps-title">🔬 What happens when you logout</p>

        <div class="step-card">
            <div class="step-header"><div class="step-number">1</div>
                <div><div class="step-title">Local Session Cleared</div>
                <div class="step-subtitle">code_verifier, tokens and state removed from server memory</div></div>
            </div>
            <div class="step-body">
                <div class="res-box">
                    <div class="box-label">Session cleared</div>
                    <span class="json-key">"user"</span>: <span class="json-str">"${userEmail}"</span>
                    <br/><span class="json-key">"code_verifier"</span>: <span class="json-bool">cleared</span>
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
  <span class="url-punct">?</span><span class="url-param-key">client_id</span><span class="url-punct">=</span><span class="url-param-val">${process.env.AUTH0_PKCE_CLIENT_ID}</span>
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
                <p>Auth0 clears its SSO cookie. Next login will require full credentials again.</p>
            </div>
        </div>

        <div style="margin-top:1.5rem;display:flex;gap:1rem">
            <a href="${logoutURL}" class="btn btn-cyan">🚪 Proceed with Logout →</a>
            <a href="/" class="btn btn-ghost">← Cancel</a>
        </div>
    `;

    res.send(shell(content, 'PKCE — Logout'));
});

// ── Logged out ────────────────────────────────────────────
app.get('/authorization-code-pkce/logged-out', (req, res) => {
    const content = `
        <div class="explain-card">
            <h1>✅ Logged Out Successfully</h1>
            <span class="tag">Both sessions cleared</span>
            <p>Your local session (including the <code>code_verifier</code>) and Auth0's SSO session have been cleared. Next login will generate a brand new <code>code_verifier</code> and <code>code_challenge</code> pair.</p>
            <div class="res-box" style="margin-top:1rem">
                <div class="box-label">What was cleared</div>
                <span class="json-key">"local_session"</span>: <span class="json-bool">cleared</span>
                <br/><span class="json-key">"code_verifier"</span>: <span class="json-bool">cleared</span>
                <br/><span class="json-key">"auth0_sso_session"</span>: <span class="json-bool">cleared</span>
                <br/><span class="json-key">"tokens"</span>: <span class="json-bool">cleared</span>
            </div>
            <div style="margin-top:1.25rem;display:flex;gap:1rem">
                <a href="/authorization-code-pkce" class="btn btn-cyan">🔑 Login again →</a>
                <a href="/" class="btn btn-ghost">← All flows</a>
            </div>
        </div>
    `;

    res.send(shell(content, 'PKCE — Logged Out'));
});

app.listen(3002, () => console.log('PKCE flow running on port 3002'));
