// ── shared.js — styles, shell, helpers shared by both RT flows ──
import crypto from 'crypto';

export const randomState   = () => crypto.randomBytes(16).toString('hex');
export const randomSession = () => crypto.randomBytes(16).toString('hex');

export const decodeJWT = (token) => {
    try {
        const [header, payload] = token.split('.');
        return {
            header:  JSON.parse(Buffer.from(header,  'base64url').toString()),
            payload: JSON.parse(Buffer.from(payload, 'base64url').toString()),
        };
    } catch { return null; }
};

export const prettyJSON = (obj) =>
    JSON.stringify(obj, null, 2)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"([^"]+)":/g,   '<span class="json-key">"$1"</span>:')
        .replace(/: "([^"]+)"/g,  ': <span class="json-str">"$1"</span>')
        .replace(/: (\d+)/g,       ': <span class="json-num">$1</span>')
        .replace(/: (true|false)/g, ': <span class="json-bool">$1</span>');

export const styles = `
    :root[data-theme="dark"] {
        --bg:#0f172a; --surface:#1e293b; --surface2:#263348;
        --text:#e2e8f0; --text-muted:#94a3b8; --border:#334155;
        --toggle-bg:#334155; --shadow:rgba(0,0,0,0.3); --code-bg:#0d1117;
    }
    :root[data-theme="light"] {
        --bg:#f1f5f9; --surface:#ffffff; --surface2:#f8fafc;
        --text:#0f172a; --text-muted:#64748b; --border:#e2e8f0;
        --toggle-bg:#e2e8f0; --shadow:rgba(0,0,0,0.08); --code-bg:#161b22;
    }
    * { box-sizing:border-box; margin:0; padding:0; }
    body { font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif; background:var(--bg); color:var(--text); min-height:100vh; transition:background .3s,color .3s; }

    .top-bar { display:flex; align-items:center; justify-content:space-between; padding:1rem 2rem; border-bottom:1px solid var(--border); position:sticky; top:0; background:var(--bg); z-index:100; }
    .back-link { text-decoration:none; color:var(--text-muted); font-size:.9rem; display:flex; align-items:center; gap:.4rem; }
    .back-link:hover { color:var(--text); }
    .top-center { font-size:1rem; font-weight:700; }
    .theme-toggle { background:var(--toggle-bg); border:none; border-radius:999px; padding:.35rem .9rem; cursor:pointer; font-size:.82rem; font-weight:600; color:var(--text); }
    .btn-logout { background:rgba(220,38,38,.15); color:#f87171; border:1px solid rgba(220,38,38,.3); border-radius:999px; padding:.35rem .9rem; font-size:.82rem; font-weight:600; text-decoration:none; }

    .page { max-width:960px; margin:0 auto; padding:2rem; }

    .explain-card { background:var(--surface); border:1px solid var(--border); border-radius:12px; padding:2rem; margin-bottom:2rem; box-shadow:0 2px 12px var(--shadow); }
    .explain-card h1 { font-size:1.6rem; font-weight:700; margin-bottom:.5rem; }
    .explain-card p  { color:var(--text-muted); line-height:1.75; margin-bottom:1rem; }
    .explain-card h3 { font-size:1rem; font-weight:700; margin:1.5rem 0 .75rem; }

    .tag         { display:inline-block; font-size:.72rem; padding:.2rem .6rem; border-radius:999px; font-weight:600; margin-bottom:1rem; margin-right:.4rem; }
    .tag-purple  { background:rgba(124,58,237,.2);  color:#a78bfa; }
    .tag-cyan    { background:rgba(8,145,178,.2);   color:#38bdf8; }
    .tag-gray    { background:rgba(100,116,139,.2); color:#94a3b8; }

    /* Step cards */
    .steps-title { font-size:.78rem; font-weight:700; margin-bottom:1.25rem; color:var(--text-muted); text-transform:uppercase; letter-spacing:.06em; }
    .step-card { background:var(--surface); border:1px solid var(--border); border-radius:12px; margin-bottom:1.25rem; overflow:hidden; box-shadow:0 2px 8px var(--shadow); }
    .step-header { display:flex; align-items:center; gap:1rem; padding:1rem 1.5rem; border-bottom:1px solid var(--border); background:var(--surface2); }
    .step-number { width:28px; height:28px; border-radius:50%; color:white; font-size:.8rem; font-weight:700; display:flex; align-items:center; justify-content:center; flex-shrink:0; }
    .step-number.done    { background:#059669; }
    .step-number.waiting { background:#334155; }
    .step-title    { font-weight:700; font-size:.95rem; }
    .step-subtitle { font-size:.8rem; color:var(--text-muted); margin-top:.1rem; }
    .step-body { padding:1.25rem 1.5rem; }
    .step-body p { color:var(--text-muted); font-size:.88rem; line-height:1.65; margin-bottom:.75rem; }

    /* Timers */
    .timers-grid { display:grid; grid-template-columns:1fr 1fr 1fr; gap:1rem; margin-bottom:1.25rem; }
    @media(max-width:700px){ .timers-grid { grid-template-columns:1fr; } }
    .timer-card { border-radius:12px; padding:1.25rem; text-align:center; }
    .timer-label { font-size:.7rem; font-weight:700; text-transform:uppercase; letter-spacing:.08em; margin-bottom:.4rem; }
    .timer-value { font-family:monospace; font-size:1.8rem; font-weight:700; }
    .timer-value.ok     { color:#34d399; }
    .timer-value.warn   { color:#fbbf24; }
    .timer-value.urgent { color:#f87171; animation:blink 1s infinite; }
    @keyframes blink { 0%,100%{opacity:1;} 50%{opacity:.4;} }
    .timer-sub  { font-size:.7rem; color:var(--text-muted); margin-top:.3rem; line-height:1.4; }
    .timer-bar-bg { background:var(--border); border-radius:999px; height:4px; margin-top:.75rem; overflow:hidden; }
    .timer-bar    { height:4px; border-radius:999px; transition:width 1s linear; }

    /* Config box */
    .config-box { background:var(--surface2); border:1px solid var(--border); border-radius:10px; padding:1rem 1.25rem; margin:1rem 0; }
    .config-box-title { font-size:.72rem; font-weight:700; text-transform:uppercase; letter-spacing:.08em; color:var(--text-muted); margin-bottom:.75rem; }
    .config-row { display:flex; align-items:flex-start; gap:1rem; padding:.45rem 0; border-bottom:1px solid var(--border); font-size:.82rem; flex-wrap:wrap; }
    .config-row:last-child { border-bottom:none; }
    .config-key  { font-family:monospace; color:#f8cc61; min-width:220px; }
    .config-val  { font-family:monospace; color:#34d399; font-weight:700; min-width:60px; }
    .config-desc { color:var(--text-muted); font-size:.78rem; flex:1; }

    /* Request/response boxes */
    .req-box { background:var(--code-bg); border:1px solid #1d4ed8; border-radius:8px; padding:1.25rem; font-family:monospace; font-size:.8rem; line-height:1.9; overflow-x:auto; margin:.75rem 0; }
    .res-box { background:var(--code-bg); border:1px solid #059669; border-radius:8px; padding:1.25rem; font-family:monospace; font-size:.8rem; line-height:1.9; overflow-x:auto; margin:.75rem 0; }
    .err-box { background:var(--code-bg); border:1px solid #DC2626; border-radius:8px; padding:1.25rem; font-family:monospace; font-size:.8rem; line-height:1.9; overflow-x:auto; margin:.75rem 0; }
    .box-label { font-size:.68rem; font-weight:700; letter-spacing:.08em; text-transform:uppercase; margin-bottom:.6rem; display:block; }
    .req-box .box-label { color:#60a5fa; }
    .res-box .box-label { color:#34d399; }
    .err-box .box-label { color:#f87171; }
    .param-line { display:flex; gap:.75rem; padding:.25rem 0; border-bottom:1px solid rgba(255,255,255,.04); }
    .param-line:last-child { border-bottom:none; }
    .param-k { color:#f8cc61; min-width:160px; font-weight:700; }
    .param-v { color:#a5d6ff; word-break:break-all; flex:1; }
    .param-v.masked { color:#475569; letter-spacing:2px; }
    .param-note { color:#94a3b8; font-size:.72rem; }

    /* Token cards */
    .token-card { background:var(--surface2); border:1px solid var(--border); border-radius:10px; margin-bottom:1rem; overflow:hidden; }
    .token-card-header { display:flex; align-items:center; justify-content:space-between; padding:.65rem 1rem; border-bottom:1px solid var(--border); }
    .token-card-name   { font-family:monospace; font-weight:700; font-size:.85rem; }
    .token-card-name.at    { color:#7ee787; }
    .token-card-name.it    { color:#79c0ff; }
    .token-card-name.rt    { color:#c084fc; }
    .token-card-name.plain { color:#f8cc61; }
    .token-card-body { padding:.85rem 1rem; }
    .token-raw { font-family:monospace; font-size:.75rem; color:#475569; letter-spacing:2px; word-break:break-all; line-height:1.6; }
    .token-raw.revealed { color:#a5d6ff; letter-spacing:0; }
    .token-meta-row { display:flex; gap:.5rem; align-items:flex-start; font-size:.8rem; margin-bottom:.4rem; flex-wrap:wrap; }
    .token-meta-label { color:var(--text-muted); min-width:120px; }
    .token-meta-val   { font-family:monospace; color:var(--text); word-break:break-all; flex:1; }

    /* JWT decode */
    .jwt-section { margin-top:.75rem; border-top:1px solid var(--border); padding-top:.75rem; }
    .jwt-parts-table { width:100%; border-collapse:collapse; font-family:monospace; font-size:.78rem; }
    .jwt-parts-table th { text-align:left; padding:.4rem .6rem; font-size:.68rem; font-weight:700; text-transform:uppercase; letter-spacing:.06em; border-bottom:1px solid var(--border); }
    .jwt-parts-table td { padding:.6rem; vertical-align:top; border-bottom:1px solid var(--border); }
    .jwt-parts-table tr:last-child td { border-bottom:none; }
    .jwt-part-name { font-weight:700; font-size:.7rem; text-transform:uppercase; letter-spacing:.06em; margin-bottom:.25rem; }
    .jwt-header-col  .jwt-part-name { color:#f8cc61; }
    .jwt-payload-col .jwt-part-name { color:#79c0ff; }
    .jwt-sig-col     .jwt-part-name { color:#7ee787; }
    .jwt-header-col  { background:rgba(248,204,97,.05);  border-left:3px solid rgba(248,204,97,.4)  !important; }
    .jwt-payload-col { background:rgba(121,192,255,.05); border-left:3px solid rgba(121,192,255,.4) !important; }
    .jwt-sig-col     { background:rgba(126,231,135,.05); border-left:3px solid rgba(126,231,135,.4) !important; }
    .jwt-desc { font-size:.72rem; color:var(--text-muted); font-family:sans-serif; margin-bottom:.4rem; }

    /* Compare */
    .compare-grid { display:grid; grid-template-columns:1fr 1fr; gap:1rem; margin-top:1rem; }
    @media(max-width:700px){ .compare-grid { grid-template-columns:1fr; } }
    .compare-col { border-radius:10px; overflow:hidden; border:1px solid var(--border); }
    .compare-col-header { padding:.75rem 1rem; font-size:.78rem; font-weight:700; text-transform:uppercase; letter-spacing:.06em; }
    .compare-col-body   { padding:1rem; background:var(--code-bg); font-family:monospace; font-size:.78rem; }
    .col-old .compare-col-header { background:rgba(220,38,38,.1);  color:#f87171; border-color:rgba(220,38,38,.3); }
    .col-new .compare-col-header { background:rgba(5,150,105,.1);  color:#34d399; border-color:rgba(5,150,105,.3); }

    /* Badges */
    .rt-same { display:inline-block; background:rgba(5,150,105,.15);  color:#34d399; border-radius:6px; padding:.3rem .75rem; font-size:.8rem; font-weight:700; margin-top:.5rem; }
    .rt-diff { display:inline-block; background:rgba(8,145,178,.15);  color:#38bdf8; border-radius:6px; padding:.3rem .75rem; font-size:.8rem; font-weight:700; margin-top:.5rem; }
    .state-ok  { display:inline-block; background:rgba(5,150,105,.15);  color:#34d399; border-radius:4px; padding:.15rem .5rem; font-size:.78rem; font-weight:700; }
    .state-err { display:inline-block; background:rgba(220,38,38,.15); color:#f87171; border-radius:4px; padding:.15rem .5rem; font-size:.78rem; font-weight:700; }

    /* Error card */
    .error-card { background:rgba(220,38,38,.08); border:1px solid rgba(220,38,38,.3); border-radius:10px; padding:1.25rem; margin-top:1rem; }
    .error-card-title { font-size:.78rem; font-weight:700; text-transform:uppercase; letter-spacing:.08em; color:#f87171; margin-bottom:.75rem; }
    .error-card p { color:var(--text-muted); font-size:.85rem; line-height:1.65; margin-bottom:.5rem; }

    /* Reuse attack */
    .attack-card { background:rgba(220,38,38,.06); border:2px dashed rgba(220,38,38,.4); border-radius:10px; padding:1.25rem; margin-top:1rem; }
    .attack-card-title { font-size:.78rem; font-weight:700; text-transform:uppercase; letter-spacing:.08em; color:#f87171; margin-bottom:.75rem; }

    /* History */
    .history-log { background:var(--code-bg); border:1px solid var(--border); border-radius:8px; padding:1rem; font-family:monospace; font-size:.78rem; max-height:200px; overflow-y:auto; }
    .history-row { display:flex; gap:1rem; padding:.3rem 0; border-bottom:1px solid var(--border); }
    .history-row:last-child { border-bottom:none; }
    .history-time   { color:#94a3b8; min-width:80px; }
    .history-ok     { color:#34d399; }
    .history-err    { color:#f87171; }
    .history-detail { color:var(--text-muted); flex:1; word-break:break-all; }

    /* JSON colors */
    .json-key  { color:#79c0ff; }
    .json-str  { color:#a5d6ff; }
    .json-num  { color:#f8cc61; }
    .json-bool { color:#ff7b72; }

    /* Buttons */
    .btn { display:inline-block; padding:.6rem 1.4rem; border-radius:8px; font-size:.88rem; font-weight:700; cursor:pointer; text-decoration:none; border:none; transition:opacity .2s,transform .1s; }
    .btn:hover { opacity:.88; transform:translateY(-1px); }
    .btn:active { transform:translateY(0); }
    .btn-purple { background:#7C3AED; color:white; }
    .btn-cyan   { background:#0891B2; color:white; }
    .btn-red    { background:#DC2626; color:white; }
    .btn-sm { padding:.3rem .75rem; font-size:.75rem; border-radius:6px; }
    .btn-ghost { background:var(--surface2); color:var(--text-muted); border:1px solid var(--border); }

    /* Mode cards */
    .mode-grid { display:grid; grid-template-columns:1fr 1fr; gap:1.5rem; margin-bottom:2rem; }
    @media(max-width:640px){ .mode-grid { grid-template-columns:1fr; } }
    .mode-card { border-radius:12px; overflow:hidden; border:1px solid var(--border); box-shadow:0 2px 12px var(--shadow); transition:transform .2s; }
    .mode-card:hover { transform:translateY(-3px); }
    .mode-card-header { padding:1.5rem; }
    .mode-card-header h2 { font-size:1.2rem; font-weight:700; color:#fff; margin-top:.75rem; }
    .mode-card-header p  { font-size:.82rem; color:rgba(255,255,255,.75); margin-top:.35rem; }
    .mode-card-body { padding:1.25rem 1.5rem; background:var(--surface); }
    .mode-card-body p { font-size:.85rem; color:var(--text-muted); line-height:1.65; margin-bottom:1rem; }
    .mode-badge { display:inline-block; font-size:.68rem; padding:.2rem .6rem; border-radius:999px; font-weight:700; background:rgba(255,255,255,.2); color:#fff; margin-bottom:.5rem; }

    /* Diff table */
    .diff-table { width:100%; border-collapse:collapse; font-size:.83rem; margin-top:.75rem; }
    .diff-table th { text-align:left; padding:.5rem .75rem; color:var(--text-muted); font-weight:600; border-bottom:1px solid var(--border); font-size:.75rem; text-transform:uppercase; }
    .diff-table td { padding:.6rem .75rem; border-bottom:1px solid var(--border); vertical-align:top; }
    .diff-table tr:last-child td { border-bottom:none; }
    .diff-label  { color:var(--text-muted); font-size:.82rem; }
    .diff-purple { color:#a78bfa; font-family:monospace; font-size:.82rem; }
    .diff-cyan   { color:#38bdf8; font-family:monospace; font-size:.82rem; }
`;

export const makeShell = (accentColor, flowTitle, logoutHref = null) =>
    (content, title = flowTitle, extraScript = '') => `<!DOCTYPE html>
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
        <span class="top-center">♻️ ${flowTitle}</span>
        <div style="display:flex;gap:.6rem;align-items:center">
            ${logoutHref ? `<a href="${logoutHref}" class="btn-logout">🚪 Logout</a>` : ''}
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
            const el  = document.getElementById(id);
            const btn = document.getElementById(btnId);
            if (el.dataset.visible === 'true') {
                el.textContent = el.dataset.masked;
                el.classList.remove('revealed');
                el.dataset.visible = 'false';
                if (btn) btn.textContent = '👁 Show';
            } else {
                el.textContent = el.dataset.real;
                el.classList.add('revealed');
                el.dataset.visible = 'true';
                if (btn) btn.textContent = '🙈 Hide';
            }
        }
        function copyVal(id) {
            navigator.clipboard.writeText(document.getElementById(id).dataset.real);
        }
        ${extraScript}
    </script>
</body>
</html>`;

// ── Token card ────────────────────────────────────────────
export const tokenCard = (label, value, id, colorClass, description, decoded = null) => {
    if (!value) return '';
    const masked   = '••••••••••••' + value.slice(-8);
    const jwtBlock = decoded ? `
        <div class="jwt-section">
            <table class="jwt-parts-table">
                <thead><tr>
                    <th style="color:#f8cc61">Header</th>
                    <th style="color:#79c0ff">Payload</th>
                    <th style="color:#7ee787">Signature</th>
                </tr></thead>
                <tbody><tr>
                    <td class="jwt-header-col">
                        <div class="jwt-part-name">Header</div>
                        <pre>${prettyJSON(decoded.header)}</pre>
                    </td>
                    <td class="jwt-payload-col">
                        <div class="jwt-part-name">Payload</div>
                        <pre>${prettyJSON(decoded.payload)}</pre>
                    </td>
                    <td class="jwt-sig-col">
                        <div class="jwt-part-name">Signature</div>
                        <span style="color:#7ee787;font-size:.7rem">RS256 · Auth0 private key</span><br/>
                        <span style="color:#94a3b8;font-size:.7rem">Verify: /.well-known/jwks.json</span>
                    </td>
                </tr></tbody>
            </table>
        </div>` : '';

    return `
    <div class="token-card">
        <div class="token-card-header">
            <span class="token-card-name ${colorClass}">${label}</span>
            <div style="display:flex;gap:.4rem">
                <button class="btn btn-ghost btn-sm" id="${id}-btn" onclick="toggleSecret('${id}','${id}-btn')">👁 Show</button>
                <button class="btn btn-ghost btn-sm" onclick="copyVal('${id}')">Copy</button>
            </div>
        </div>
        <div class="token-card-body">
            <div class="jwt-desc" style="margin-bottom:.5rem">${description}</div>
            <div class="token-raw" id="${id}" data-real="${value}" data-masked="${masked}" data-visible="false">${masked}</div>
            ${jwtBlock}
        </div>
    </div>`;
};

// ── Render a detailed token endpoint request box ──────────
export const renderRequest = (url, params, maskedKeys = []) => {
    const lines = Object.entries(params).map(([k, v]) => {
        const isMasked = maskedKeys.includes(k);
        return `<div class="param-line">
            <span class="param-k">${k}</span>
            <span class="param-v ${isMasked ? 'masked' : ''}">${isMasked ? '████████████████████' : v}</span>
            ${getParamNote(k)}
        </div>`;
    }).join('');

    return `<div class="req-box">
        <span class="box-label">→ POST ${url}</span>
        <div style="margin-top:.25rem">Content-Type: application/json</div>
        <div style="margin-top:.75rem">${lines}</div>
    </div>`;
};

// ── Render a detailed token endpoint response box ─────────
export const renderResponse = (data, isError = false) => {
    const boxClass = isError ? 'err-box' : 'res-box';
    const lines = Object.entries(data).map(([k, v]) => {
        const isToken = ['access_token','id_token','refresh_token'].includes(k);
        const display = isToken && typeof v === 'string' ? v.slice(0,30) + '...' : JSON.stringify(v);
        return `<div class="param-line">
            <span class="param-k">${k}</span>
            <span class="param-v">${display}</span>
            ${getResponseNote(k)}
        </div>`;
    }).join('');

    return `<div class="${boxClass}">
        <span class="box-label">← Auth0 Response ${isError ? '❌' : '✅'}</span>
        <div style="margin-top:.75rem">${lines}</div>
    </div>`;
};

function getParamNote(key) {
    const notes = {
        grant_type:    'Which OAuth flow is being used',
        code:          'One-time authorization code from /authorize redirect',
        refresh_token: 'The refresh token being exchanged for a new AT',
        client_id:     'Your app\'s identifier in Auth0',
        client_secret: 'Your app\'s secret — proves request is genuine',
        redirect_uri:  'Must exactly match what was sent to /authorize',
        scope:         'offline_access is required to receive a refresh_token',
        audience:      'The API this token will be used for',
        code_verifier: 'PKCE proof — SHA256 of this must equal the code_challenge sent earlier',
    };
    const note = notes[key];
    return note ? `<span class="param-note">// ${note}</span>` : '';
}

function getResponseNote(key) {
    const notes = {
        access_token:  '→ Use this to call APIs (Authorization: Bearer ...)',
        id_token:      '→ OIDC identity claims — decode to see user info',
        refresh_token: '→ Store securely — exchange this for new tokens later',
        expires_in:    '→ Seconds until access_token expires',
        token_type:    '→ Always Bearer',
        scope:         '→ Scopes actually granted (may differ from requested)',
        error:         '→ OAuth error code',
        error_description: '→ Human readable explanation',
    };
    const note = notes[key];
    return note ? `<span class="param-note">// ${note}</span>` : '';
}
