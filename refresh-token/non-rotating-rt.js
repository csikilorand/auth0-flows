import express from 'express';
import {
    randomState, randomSession, decodeJWT, prettyJSON,
    makeShell, tokenCard, renderRequest, renderResponse
} from './shared.js';

export const router = express.Router();

// ── Session store ─────────────────────────────────────────
const sessions = new Map();

const ACCENT       = '#7C3AED';
const ACCENT_LIGHT = 'rgba(124,58,237,0.15)';
const ACCENT_BORDER= 'rgba(124,58,237,0.35)';
const ACCENT_TEXT  = '#a78bfa';
const AT_TTL       = 30;   // seconds — set this in Auth0 app settings
const RT_IDLE_TTL  = 60;   // seconds — Auth0 idle lifetime
const RT_ABS_TTL   = 120;  // seconds — Auth0 absolute lifetime

const shell = makeShell(ACCENT, 'Non-Rotating RT');

// ── Main page — explanation ───────────────────────────────
router.get('/', (req, res) => {
    const content = `
        <div class="explain-card">
            <h1>🔄 Non-Rotating Refresh Token</h1>
            <span class="tag tag-purple">Same RT reused forever</span>

            <p>In this mode the <strong>same refresh token is reused on every exchange</strong>.
            You send it, get a new access token back, and the refresh token value never changes.
            It stays valid until one of the two expiry clocks runs out.</p>

            <div class="config-box">
                <div class="config-box-title">⚙️ Auth0 Configuration — Non-Rotating App</div>
                <div class="config-row">
                    <span class="config-key">Access Token Lifetime</span>
                    <span class="config-val">30s</span>
                    <span class="config-desc">Short so you can watch it expire live during the demo</span>
                </div>
                <div class="config-row">
                    <span class="config-key">RT Rotation</span>
                    <span class="config-val" style="color:#a78bfa">OFF</span>
                    <span class="config-desc">Same RT returned every time — no new RT issued on refresh</span>
                </div>
                <div class="config-row">
                    <span class="config-key">RT Idle Lifetime</span>
                    <span class="config-val">60s</span>
                    <span class="config-desc">RT expires if you don't use it for 60 consecutive seconds — clock resets on each refresh</span>
                </div>
                <div class="config-row">
                    <span class="config-key">RT Absolute (Max) Lifetime</span>
                    <span class="config-val">120s</span>
                    <span class="config-desc">Hard ceiling — RT always dies 120s after login regardless of how often you refresh</span>
                </div>
                <div class="config-row">
                    <span class="config-key">Reuse Detection</span>
                    <span class="config-val" style="color:#94a3b8">N/A</span>
                    <span class="config-desc">Not applicable — the same RT is supposed to be reused every time</span>
                </div>
            </div>

            <h3>The two expiry clocks explained</h3>
            <p>Both clocks run simultaneously from the moment you login. The RT dies when <strong>either one</strong> hits zero first:</p>
            <div class="config-box">
                <div class="config-row">
                    <span class="config-key">🔄 Idle clock (60s)</span>
                    <span class="config-val" style="color:#fbbf24">resets</span>
                    <span class="config-desc">Counts up from your last refresh. If you don't refresh for 60s straight → RT dies. Every successful refresh resets this clock back to 0.</span>
                </div>
                <div class="config-row">
                    <span class="config-key">⏳ Absolute clock (120s)</span>
                    <span class="config-val" style="color:#f87171">never resets</span>
                    <span class="config-desc">Counts up from login time. No matter how often you refresh — after 120s from login the RT is dead. Period.</span>
                </div>
            </div>

            <h3>Scenarios to try in the demo</h3>
            <div class="config-box">
                <div class="config-row">
                    <span class="config-key">Scenario A — Normal use</span>
                    <span class="config-desc">Refresh every 20s → idle clock resets → works until absolute clock hits 120s</span>
                </div>
                <div class="config-row">
                    <span class="config-key">Scenario B — Idle expiry</span>
                    <span class="config-desc">Login → wait 60s without refreshing → click refresh → invalid_grant (idle clock killed it)</span>
                </div>
                <div class="config-row">
                    <span class="config-key">Scenario C — Absolute expiry</span>
                    <span class="config-desc">Refresh every 20s → after 120s total from login → invalid_grant (absolute clock killed it)</span>
                </div>
            </div>
        </div>

        <a href="/refresh-token/non-rotating/start" class="btn btn-purple">🔄 Start Non-Rotating Demo →</a>
    `;
    res.send(shell(content, 'Non-Rotating RT — Explanation'));
});

// ── Start — redirect to Auth0 /authorize ─────────────────
router.get('/start', (req, res) => {
    const state     = randomState();
    const sessionId = randomSession();

    sessions.set(sessionId, {
        state, tokens: null,
        refreshHistory: [],
        lastRefreshToken: null,
        rtIssuedAt:   null,
        rtLastUsedAt: null,
    });

    const params = new URLSearchParams({
        response_type: 'code',
        client_id:     process.env.AUTH0_RT_CLIENT_ID,
        redirect_uri:  `${process.env.BASE_URL}/refresh-token/non-rotating/callback`,
        scope:         'openid profile email offline_access',
        audience:      process.env.AUTH0_AUDIENCE,
        state:         `${sessionId}:${state}`,
    });

    const authorizeURL = `https://${process.env.AUTH0_DOMAIN}/authorize?${params}`;

    const content = `
        <div class="explain-card">
            <h1>Step 1 — Login to Get Initial Tokens</h1>
            <span class="tag tag-purple">Authorization Code Flow</span>
            <p>We first do a standard Authorization Code login to get a refresh token.
            The <code>offline_access</code> scope is what tells Auth0 to include a refresh token in the response.</p>
        </div>

        <div class="step-card">
            <div class="step-header">
                <div class="step-number" style="background:${ACCENT}">1</div>
                <div><div class="step-title">Authorization URL Built</div>
                <div class="step-subtitle">GET https://${process.env.AUTH0_DOMAIN}/authorize</div></div>
            </div>
            <div class="step-body">
                ${renderRequest(`https://${process.env.AUTH0_DOMAIN}/authorize`, {
                    response_type: 'code',
                    client_id:     process.env.AUTH0_RT_CLIENT_ID,
                    redirect_uri:  `${process.env.BASE_URL}/refresh-token/non-rotating/callback`,
                    scope:         'openid profile email offline_access',
                    audience:      process.env.AUTH0_AUDIENCE,
                    state:         `${sessionId}:${state}`,
                })}
                <a href="${authorizeURL}" class="btn btn-purple">🔐 Login with Auth0 →</a>
            </div>
        </div>
    `;
    res.send(shell(content, 'Non-Rotating RT — Login'));
});

// ── Callback ──────────────────────────────────────────────
router.get('/callback', async (req, res) => {
    const { code, state: stateParam, error, error_description } = req.query;

    if (error) {
        return res.send(shell(`<div class="explain-card"><h1>❌ Auth0 Error</h1>
            <p style="color:#f87171">${error}: ${error_description}</p>
            <a href="/refresh-token/non-rotating" class="btn btn-ghost" style="margin-top:1rem">← Back</a>
        </div>`));
    }

    const [sessionId, state] = (stateParam || '').split(':');
    const session = sessions.get(sessionId);

    if (!session || session.state !== state) {
        return res.send(shell(`<div class="explain-card"><h1>❌ State mismatch</h1>
            <p style="color:#f87171">CSRF check failed. Start over.</p>
            <a href="/refresh-token/non-rotating" class="btn btn-ghost" style="margin-top:1rem">← Back</a>
        </div>`));
    }

    const tokenURL  = `https://${process.env.AUTH0_DOMAIN}/oauth/token`;
    const reqParams = {
        grant_type:    'authorization_code',
        code,
        redirect_uri:  `${process.env.BASE_URL}/refresh-token/non-rotating/callback`,
        client_id:     process.env.AUTH0_RT_CLIENT_ID,
        client_secret: process.env.AUTH0_RT_CLIENT_SECRET,
    };

    let tokenResponse = null;
    let tokenError    = null;
    try {
        const r = await fetch(tokenURL, {
            method:  'POST',
            headers: { 'Content-Type': 'application/json' },
            body:    JSON.stringify(reqParams),
        });
        tokenResponse = await r.json();
    } catch (e) { tokenError = e.message; }

    const hasRT = !!tokenResponse?.refresh_token;

    if (!tokenError && tokenResponse?.access_token) {
        session.tokens       = tokenResponse;
        session.rtIssuedAt   = Date.now();
        session.rtLastUsedAt = Date.now();
        session.lastRefreshToken = tokenResponse.refresh_token || null;
        sessions.set(sessionId, session);
    }

    const content = `
        <div class="explain-card">
            <h1>Step 2 — Initial Tokens Received</h1>
            <span class="tag tag-purple">Authorization Code Exchange</span>
            <p>The authorization code was exchanged for tokens. Check the response below —
            the <code>refresh_token</code> field tells us whether Auth0 granted one.</p>
        </div>

        <div class="step-card">
            <div class="step-header">
                <div class="step-number done">2</div>
                <div><div class="step-title">Token Exchange — Full Request & Response</div>
                <div class="step-subtitle">POST ${tokenURL}</div></div>
            </div>
            <div class="step-body">
                ${renderRequest(tokenURL, reqParams, ['client_secret'])}

                ${tokenError
                    ? `<div class="err-box"><span class="box-label">Network Error</span>${tokenError}</div>`
                    : renderResponse(tokenResponse, !!tokenResponse?.error)
                }

                ${!hasRT && !tokenError && !tokenResponse?.error ? `
                <div class="error-card" style="margin-top:1rem">
                    <div class="error-card-title">⚠️ No refresh_token in response</div>
                    <p>Auth0 did not return a refresh token even though <code>offline_access</code> was requested. Check:</p>
                    <div class="config-box" style="margin-top:.75rem">
                        <div class="config-row"><span class="config-key">Grant type enabled?</span><span class="config-desc">Auth0 → your app → Settings → Advanced Settings → Grant Types → ✅ Refresh Token must be checked</span></div>
                        <div class="config-row"><span class="config-key">App type correct?</span><span class="config-desc">Must be Regular Web Application — not SPA</span></div>
                        <div class="config-row"><span class="config-key">offline_access allowed?</span><span class="config-desc">Auth0 → APIs → your API → Settings → Allow Offline Access must be ON</span></div>
                    </div>
                    <a href="/refresh-token/non-rotating/start" class="btn btn-purple btn-sm" style="margin-top:.75rem">🔄 Try again →</a>
                </div>` : ''}

                ${hasRT ? `
                <div style="margin-top:1rem">
                    ${tokenCard('access_token',  tokenResponse.access_token,  'at0', 'at', 'Short-lived (30s) — used to call APIs', decodeJWT(tokenResponse.access_token))}
                    ${tokenCard('id_token',      tokenResponse.id_token,      'it0', 'it', 'OIDC identity token — contains user claims', decodeJWT(tokenResponse.id_token))}
                    ${tokenCard('refresh_token', tokenResponse.refresh_token, 'rt0', 'rt', '✅ Refresh token received — same value will be reused on every exchange')}
                    <div class="token-card">
                        <div class="token-card-header"><span class="token-card-name plain">Metadata</span></div>
                        <div class="token-card-body">
                            <div class="token-meta-row"><span class="token-meta-label">expires_in</span><span class="token-meta-val">${tokenResponse.expires_in}s</span></div>
                            <div class="token-meta-row"><span class="token-meta-label">token_type</span><span class="token-meta-val">${tokenResponse.token_type}</span></div>
                            <div class="token-meta-row"><span class="token-meta-label">scope</span><span class="token-meta-val">${tokenResponse.scope || 'not returned'}</span></div>
                        </div>
                    </div>
                    <a href="/refresh-token/non-rotating/dashboard?session=${sessionId}" class="btn btn-purple" style="margin-top:.75rem">Go to Dashboard →</a>
                </div>` : ''}
            </div>
        </div>
    `;
    res.send(shell(content, 'Non-Rotating RT — Callback'));
});

// ── Dashboard ─────────────────────────────────────────────
router.get('/dashboard', (req, res) => {
    const { session: sessionId } = req.query;
    const session = sessions.get(sessionId);
    if (!session?.tokens) return res.redirect('/refresh-token/non-rotating');

    const tokens   = session.tokens;
    const decoded  = decodeJWT(tokens.access_token);
    const atExp    = decoded?.payload?.exp || 0;
    const atIat    = decoded?.payload?.iat || 0;
    const atTTL    = atExp - atIat;

    const rtIssuedAt   = session.rtIssuedAt   || Date.now();
    const rtLastUsedAt = session.rtLastUsedAt || Date.now();

    const historyHTML = session.refreshHistory.length === 0
        ? '<div style="color:#475569;font-size:.78rem;padding:.5rem">No refreshes yet — click the button above</div>'
        : session.refreshHistory.slice(0, 20).map(h => `
            <div class="history-row">
                <span class="history-time">${h.time}</span>
                <span class="${h.ok ? 'history-ok' : 'history-err'}">${h.ok ? '✅' : '❌'}</span>
                <span class="history-detail">${h.detail}</span>
            </div>`).join('');

    const content = `
        <div class="explain-card">
            <h1>🔄 Non-Rotating RT Dashboard</h1>
            <span class="tag tag-purple">Same RT every time</span>
            <p>Watch all three timers. The AT resets on each refresh. The RT idle clock resets on each refresh.
            The RT absolute clock <strong>never resets</strong> — it counts from login time.
            Try the three scenarios from the explanation page.</p>
            <a href="/refresh-token/non-rotating" class="btn btn-ghost btn-sm">← Explanation</a>
        </div>

        <!-- Three timers -->
        <div class="timers-grid">
            <div class="timer-card" style="background:${ACCENT_LIGHT};border:1px solid ${ACCENT_BORDER}">
                <div class="timer-label" style="color:${ACCENT_TEXT}">⏱ Access Token</div>
                <div class="timer-value ok" id="at-val">--:--</div>
                <div class="timer-sub" id="at-sub">30s lifetime · resets on every refresh</div>
                <div class="timer-bar-bg"><div class="timer-bar" id="at-bar" style="background:${ACCENT};width:100%"></div></div>
            </div>
            <div class="timer-card" style="background:rgba(220,38,38,.06);border:1px solid rgba(220,38,38,.2)">
                <div class="timer-label" style="color:#f87171">🔄 RT Idle Clock</div>
                <div class="timer-value ok" id="idle-val">01:00</div>
                <div class="timer-sub" id="idle-sub">60s idle limit · resets on each refresh</div>
                <div class="timer-bar-bg"><div class="timer-bar" id="idle-bar" style="background:#f87171;width:100%"></div></div>
            </div>
            <div class="timer-card" style="background:rgba(220,38,38,.06);border:1px solid rgba(220,38,38,.2)">
                <div class="timer-label" style="color:#f87171">⏳ RT Absolute Clock</div>
                <div class="timer-value ok" id="abs-val">02:00</div>
                <div class="timer-sub" id="abs-sub">120s hard ceiling · NEVER resets</div>
                <div class="timer-bar-bg"><div class="timer-bar" id="abs-bar" style="background:#f87171;width:100%"></div></div>
            </div>
        </div>

        <div style="display:flex;gap:1rem;margin-bottom:1.25rem;flex-wrap:wrap">
            <button class="btn btn-purple" onclick="doRefresh()">♻️ Refresh Token Now</button>
        </div>

        <!-- Current tokens -->
        <div class="step-card">
            <div class="step-header">
                <div class="step-number done" style="background:${ACCENT}">→</div>
                <div><div class="step-title">Current Tokens</div>
                <div class="step-subtitle">Updated on every successful refresh</div></div>
            </div>
            <div class="step-body" id="current-tokens">
                ${tokenCard('access_token',  tokens.access_token,  'at-cur', 'at', 'Short-lived (30s)', decoded)}
                ${tokenCard('id_token',      tokens.id_token,      'it-cur', 'it', 'OIDC identity', decodeJWT(tokens.id_token))}
                ${tokens.refresh_token ? tokenCard('refresh_token', tokens.refresh_token, 'rt-cur', 'rt', '🔄 This SAME value will appear after every refresh — it never changes in non-rotating mode') : '<div class="error-card"><div class="error-card-title">❌ No refresh token</div><p>offline_access was not granted or Refresh Token grant type is not enabled on this app.</p></div>'}
            </div>
        </div>

        <!-- Refresh result -->
        <div id="refresh-result"></div>

        <!-- History -->
        <div class="step-card">
            <div class="step-header">
                <div class="step-number done" style="background:${ACCENT}">📋</div>
                <div><div class="step-title">Refresh History</div></div>
            </div>
            <div class="step-body">
                <div class="history-log" id="history-log">${historyHTML}</div>
            </div>
        </div>
    `;

    const extraScript = `
        let atExp      = ${atExp};
        let atTTL      = ${atTTL};
        const rtIssued = ${Math.floor(rtIssuedAt / 1000)};
        let   rtLastUsed = ${Math.floor(rtLastUsedAt / 1000)};
        const RT_IDLE  = ${RT_IDLE_TTL};
        const RT_ABS   = ${RT_ABS_TTL};
        const ACCENT   = '${ACCENT}';
        let refreshCount = 0;

        function fmt(s) {
            return String(Math.floor(Math.max(0,s)/60)).padStart(2,'0') + ':' + String(Math.max(0,s)%60).padStart(2,'0');
        }

        function tick() {
            const now = Math.floor(Date.now()/1000);

            // AT
            const atLeft = atExp - now;
            const atPct  = Math.max(0, (atLeft/atTTL)*100);
            document.getElementById('at-val').textContent = fmt(atLeft);
            document.getElementById('at-bar').style.width = atPct + '%';
            if (atLeft <= 0) {
                document.getElementById('at-val').className = 'timer-value urgent';
                document.getElementById('at-bar').style.background = '#DC2626';
                document.getElementById('at-sub').textContent = '⛔ EXPIRED — must refresh before calling APIs';
            } else if (atLeft <= 8) {
                document.getElementById('at-val').className = 'timer-value urgent';
                document.getElementById('at-bar').style.background = '#DC2626';
                document.getElementById('at-sub').textContent = '🚨 Expiring NOW!';
            } else if (atLeft <= 20) {
                document.getElementById('at-val').className = 'timer-value warn';
                document.getElementById('at-bar').style.background = '#D97706';
                document.getElementById('at-sub').textContent = '⚠️ Expiring soon — refresh proactively';
            } else {
                document.getElementById('at-val').className = 'timer-value ok';
                document.getElementById('at-bar').style.background = ACCENT;
                document.getElementById('at-sub').textContent = '✅ Valid · 30s lifetime';
            }

            // RT idle
            const idleLeft = RT_IDLE - (now - rtLastUsed);
            const idlePct  = Math.max(0, (idleLeft/RT_IDLE)*100);
            document.getElementById('idle-val').textContent = fmt(idleLeft);
            document.getElementById('idle-bar').style.width = idlePct + '%';
            if (idleLeft <= 0) {
                document.getElementById('idle-val').className = 'timer-value urgent';
                document.getElementById('idle-sub').textContent = '💀 IDLE EXPIRED — RT is dead · must re-login';
            } else if (idleLeft <= 15) {
                document.getElementById('idle-val').className = 'timer-value urgent';
                document.getElementById('idle-sub').textContent = '🚨 Idle almost zero — refresh now or lose RT!';
            } else if (idleLeft <= 30) {
                document.getElementById('idle-val').className = 'timer-value warn';
                document.getElementById('idle-sub').textContent = '⚠️ Getting idle — refresh to reset';
            } else {
                document.getElementById('idle-val').className = 'timer-value ok';
                document.getElementById('idle-sub').textContent = '✅ Active · resets to 60s on each refresh';
            }

            // RT absolute
            const absLeft = RT_ABS - (now - rtIssued);
            const absPct  = Math.max(0, (absLeft/RT_ABS)*100);
            document.getElementById('abs-val').textContent = fmt(absLeft);
            document.getElementById('abs-bar').style.width = absPct + '%';
            if (absLeft <= 0) {
                document.getElementById('abs-val').className = 'timer-value urgent';
                document.getElementById('abs-sub').textContent = '💀 ABSOLUTE EXPIRED — 120s ceiling hit · must re-login';
            } else if (absLeft <= 15) {
                document.getElementById('abs-val').className = 'timer-value urgent';
                document.getElementById('abs-sub').textContent = '🚨 Almost at 120s ceiling!';
            } else if (absLeft <= 40) {
                document.getElementById('abs-val').className = 'timer-value warn';
                document.getElementById('abs-sub').textContent = '⚠️ Approaching hard ceiling';
            } else {
                document.getElementById('abs-val').className = 'timer-value ok';
                document.getElementById('abs-sub').textContent = '✅ Under ceiling · NEVER resets';
            }
        }

        setInterval(tick, 1000);
        tick();

        async function doRefresh() {
            refreshCount++;
            const res  = await fetch('/refresh-token/non-rotating/do-refresh?session=${sessionId}');
            const data = await res.json();
            const resultEl  = document.getElementById('refresh-result');
            const historyEl = document.getElementById('history-log');
            const now = new Date().toLocaleTimeString();

            if (data.error) {
                resultEl.innerHTML = renderError(data);
                historyEl.innerHTML = '<div class="history-row"><span class="history-time">'+now+'</span><span class="history-err">❌</span><span class="history-detail">'+data.error+': '+(data.error_description||'')+'</span></div>' + historyEl.innerHTML;
                return;
            }

            // reset idle clock
            rtLastUsed = Math.floor(Date.now()/1000);

            // update AT timer
            const p = parseJWT(data.access_token);
            if (p) { atExp = p.exp; atTTL = p.exp - p.iat; }

            resultEl.innerHTML = data.html;
            historyEl.innerHTML = '<div class="history-row"><span class="history-time">'+now+'</span><span class="history-ok">✅</span><span class="history-detail">Refresh #'+refreshCount+' — new AT · SAME RT</span></div>' + historyEl.innerHTML;
        }

        function renderError(data) {
            const now      = Math.floor(Date.now()/1000);
            const idleSec  = now - rtLastUsed;
            const absSec   = now - rtIssued;
            let clock = '';
            let explain = '';

            if (data.error === 'no_refresh_token') {
                return '<div class="error-card"><div class="error-card-title">❌ No Refresh Token — Cannot Refresh</div>' +
                    '<p>' + (data.error_description||'') + '</p>' +
                    (data.checklist ? '<div class="config-box" style="margin-top:.75rem">' + data.checklist.map(c => '<div class="config-row"><span class="config-key">'+c.k+'</span><span class="config-desc">'+c.v+'</span></div>').join('') + '</div>' : '') +
                    '<a href="/refresh-token/non-rotating/start" class="btn btn-purple btn-sm" style="margin-top:.75rem">🔐 Try again →</a></div>';
            }

            if (data.error === 'invalid_grant') {
                if (absSec >= RT_ABS - 2) {
                    clock   = '⏳ Absolute clock hit 120s';
                    explain = 'The hard 120s ceiling from login was reached. Refreshing frequently does not help — the absolute clock never resets. A full re-login is required.';
                } else if (idleSec >= RT_IDLE - 2) {
                    clock   = '🔄 Idle clock hit 60s';
                    explain = 'You did not refresh for 60 consecutive seconds. The idle clock expired. Had you refreshed within 60s the idle clock would have reset and the RT would still be valid.';
                } else {
                    clock   = '❓ RT invalid or revoked';
                    explain = 'The RT was rejected for an unknown reason — it may have been manually revoked or the user changed their password.';
                }
            }

            return '<div class="error-card"><div class="error-card-title">❌ ' + data.error + (clock ? ' · ' + clock : '') + '</div>' +
                '<p>' + explain + '</p>' +
                '<div class="config-box" style="margin:.75rem 0"><div class="config-box-title">Clock diagnostics at time of failure</div>' +
                '<div class="config-row"><span class="config-key">Idle clock elapsed</span><span class="config-val">'+idleSec+'s</span><span class="config-desc">Limit: 60s — time since last refresh</span></div>' +
                '<div class="config-row"><span class="config-key">Absolute clock elapsed</span><span class="config-val">'+absSec+'s</span><span class="config-desc">Limit: 120s — time since login</span></div>' +
                '</div>' +
                (data.raw ? '<div class="err-box"><span class="box-label">← Raw Auth0 Response</span><pre>' + JSON.stringify(data.raw, null, 2) + '</pre></div>' : '') +
                '<a href="/refresh-token/non-rotating/start" class="btn btn-purple btn-sm" style="margin-top:.75rem">🔐 Login again →</a></div>';
        }

        function parseJWT(t) {
            try { return JSON.parse(atob(t.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))); }
            catch { return null; }
        }
    `;

    res.send(makeShell(ACCENT, 'Non-Rotating RT', `/refresh-token/non-rotating/logout?session=${sessionId}`)(content, 'Non-Rotating RT Dashboard', extraScript));
});

// ── Do refresh ────────────────────────────────────────────
router.get('/do-refresh', async (req, res) => {
    const { session: sessionId } = req.query;
    const session = sessions.get(sessionId);
    if (!session?.tokens) return res.json({ error: 'session_expired', error_description: 'Session not found — please login again' });

    if (!session.tokens.refresh_token) {
        return res.json({
            error: 'no_refresh_token',
            error_description: 'Auth0 did not issue a refresh token during login.',
            checklist: [
                { k: 'Grant type enabled?',    v: 'Auth0 → your app → Settings → Advanced Settings → Grant Types → ✅ Refresh Token' },
                { k: 'offline_access allowed?',v: 'Auth0 → APIs → your API → Settings → Allow Offline Access → ON' },
                { k: 'Correct app type?',       v: 'Must be Regular Web Application — not SPA or M2M' },
            ]
        });
    }

    const tokenURL  = `https://${process.env.AUTH0_DOMAIN}/oauth/token`;
    const reqParams = {
        grant_type:    'refresh_token',
        refresh_token: session.tokens.refresh_token,
        client_id:     process.env.AUTH0_RT_CLIENT_ID,
        client_secret: process.env.AUTH0_RT_CLIENT_SECRET,
    };

    let tokenResponse = null;
    try {
        const r = await fetch(tokenURL, {
            method:  'POST',
            headers: { 'Content-Type': 'application/json' },
            body:    JSON.stringify(reqParams),
        });
        tokenResponse = await r.json();
    } catch (e) {
        return res.json({ error: 'network_error', error_description: e.message });
    }

    if (tokenResponse.error) {
        return res.json({ ...tokenResponse, raw: tokenResponse });
    }

    const oldRT = session.tokens.refresh_token;
    const newRT = tokenResponse.refresh_token || oldRT; // non-rotating: no new RT in response
    const rtChanged = newRT !== oldRT;

    session.tokens = {
        ...session.tokens,
        access_token:  tokenResponse.access_token,
        id_token:      tokenResponse.id_token || session.tokens.id_token,
        refresh_token: newRT,
        expires_in:    tokenResponse.expires_in,
        scope:         tokenResponse.scope,
    };
    session.rtLastUsedAt = Date.now();
    sessions.set(sessionId, session);

    const comparisonHTML = `
        <div class="step-card">
            <div class="step-header">
                <div class="step-number done">↔️</div>
                <div><div class="step-title">Refresh Exchange — Full Details</div>
                <div class="step-subtitle">POST ${tokenURL}</div></div>
            </div>
            <div class="step-body">
                ${renderRequest(tokenURL, reqParams, ['client_secret'])}
                ${renderResponse(tokenResponse)}

                <div style="margin-top:1rem">
                    <div class="compare-grid">
                        <div class="compare-col col-old">
                            <div class="compare-col-header">Before</div>
                            <div class="compare-col-body">
                                <div class="token-meta-row"><span class="token-meta-label">access_token</span><span class="token-meta-val" style="color:#f87171">❌ was expiring</span></div>
                                <div class="token-meta-row"><span class="token-meta-label">refresh_token</span><span class="token-meta-val">${oldRT.slice(0,20)}...</span></div>
                            </div>
                        </div>
                        <div class="compare-col col-new">
                            <div class="compare-col-header">After</div>
                            <div class="compare-col-body">
                                <div class="token-meta-row"><span class="token-meta-label">access_token</span><span class="token-meta-val" style="color:#34d399">✅ fresh 30s</span></div>
                                <div class="token-meta-row"><span class="token-meta-label">refresh_token</span><span class="token-meta-val">${newRT.slice(0,20)}...</span></div>
                            </div>
                        </div>
                    </div>
                    <div style="margin-top:.75rem">
                        ${!rtChanged
                            ? `<span class="rt-same">✅ Same RT — <code>${oldRT.slice(0,16)}...</code> — value unchanged as expected in non-rotating mode</span>`
                            : `<span class="rt-diff">⚠️ Unexpected: RT changed — this should not happen in non-rotating mode</span>`
                        }
                    </div>
                </div>
            </div>
        </div>`;

    res.json({ access_token: tokenResponse.access_token, html: comparisonHTML });
});

// ── Logout ────────────────────────────────────────────────
router.get('/logout', (req, res) => {
    const { session: sessionId } = req.query;
    if (sessionId) sessions.delete(sessionId);

    const returnTo  = `${process.env.BASE_URL}/refresh-token/non-rotating/logged-out`;
    const logoutURL = `https://${process.env.AUTH0_DOMAIN}/v2/logout?${new URLSearchParams({
        client_id: process.env.AUTH0_RT_CLIENT_ID,
        returnTo,
    })}`;

    res.redirect(logoutURL);
});

router.get('/logged-out', (req, res) => {
    const content = `
        <div class="explain-card">
            <h1>✅ Logged Out</h1>
            <span class="tag tag-purple">Non-Rotating RT</span>
            <p>Session cleared. Try the rotating RT flow to compare behaviour.</p>
            <div style="display:flex;gap:1rem;margin-top:1rem;flex-wrap:wrap">
                <a href="/refresh-token/non-rotating/start" class="btn btn-purple">🔄 Try again</a>
                <a href="/refresh-token/rotating" class="btn btn-cyan">🔀 Try Rotating RT</a>
                <a href="/" class="btn btn-ghost">← All flows</a>
            </div>
        </div>`;
    res.send(shell(content, 'Non-Rotating RT — Logged Out'));
});
