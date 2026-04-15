import express from 'express';
import {
    randomState, randomSession, decodeJWT, prettyJSON,
    makeShell, tokenCard, renderRequest, renderResponse
} from './shared.js';

export const router = express.Router();

// ── Session store ─────────────────────────────────────────
const sessions = new Map();

const ACCENT       = '#0891B2';
const ACCENT_LIGHT = 'rgba(8,145,178,0.15)';
const ACCENT_BORDER= 'rgba(8,145,178,0.35)';
const ACCENT_TEXT  = '#38bdf8';
const AT_TTL       = 30;
const RT_IDLE_TTL  = 60;
const RT_ABS_TTL   = 120;
const RT_REUSE_INT = 3; // seconds leeway

const shell = makeShell(ACCENT, 'Rotating RT');

// ── Main page — explanation ───────────────────────────────
router.get('/', (req, res) => {
    const content = `
        <div class="explain-card">
            <h1>🔀 Rotating Refresh Token</h1>
            <span class="tag tag-cyan">New RT on every exchange</span>

            <p>In this mode every refresh exchange returns a <strong>brand new refresh token</strong>.
            The old one is immediately invalidated. If someone steals an old RT and tries to use it,
            Auth0 detects the reuse and <strong>revokes the entire token family</strong>.</p>

            <div class="config-box">
                <div class="config-box-title">⚙️ Auth0 Configuration — Rotating App</div>
                <div class="config-row">
                    <span class="config-key">Access Token Lifetime</span>
                    <span class="config-val">30s</span>
                    <span class="config-desc">Short so you can watch it expire live</span>
                </div>
                <div class="config-row">
                    <span class="config-key">RT Rotation</span>
                    <span class="config-val" style="color:#38bdf8">ON</span>
                    <span class="config-desc">New RT issued every time — old one immediately invalidated</span>
                </div>
                <div class="config-row">
                    <span class="config-key">Reuse Interval (Leeway)</span>
                    <span class="config-val" style="color:#38bdf8">3s</span>
                    <span class="config-desc">Reusing same RT within 3s = network retry (allowed). After 3s = reuse attack → all tokens revoked</span>
                </div>
                <div class="config-row">
                    <span class="config-key">RT Idle Lifetime</span>
                    <span class="config-val">60s</span>
                    <span class="config-desc">Applies to the current RT — resets on each exchange</span>
                </div>
                <div class="config-row">
                    <span class="config-key">RT Absolute (Family) Lifetime</span>
                    <span class="config-val">120s</span>
                    <span class="config-desc">Applies to the ENTIRE token family — mandatory when rotation is on. Never resets even though RTs change.</span>
                </div>
                <div class="config-row">
                    <span class="config-key">Reuse Detection</span>
                    <span class="config-val" style="color:#38bdf8">ON</span>
                    <span class="config-desc">If an already-used RT is presented → entire family revoked immediately</span>
                </div>
            </div>

            <h3>Key difference from non-rotating — the absolute clock tracks the FAMILY</h3>
            <div class="config-box">
                <div class="config-row">
                    <span class="config-key">Login → RT1 issued</span>
                    <span class="config-desc">Family absolute clock starts at 0s — will hit 120s and kill everything</span>
                </div>
                <div class="config-row">
                    <span class="config-key">t=30s → refresh → RT2</span>
                    <span class="config-desc">RT1 invalidated. RT2 issued. Family clock: 90s left. Idle clock: reset to 60s</span>
                </div>
                <div class="config-row">
                    <span class="config-key">t=60s → refresh → RT3</span>
                    <span class="config-desc">RT2 invalidated. RT3 issued. Family clock: 60s left. Idle clock: reset to 60s</span>
                </div>
                <div class="config-row">
                    <span class="config-key">t=121s → refresh attempt</span>
                    <span class="config-desc">❌ invalid_grant — family absolute lifetime expired. Must re-login.</span>
                </div>
            </div>

            <h3>Reuse detection — what happens</h3>
            <div class="config-box">
                <div class="config-row">
                    <span class="config-key">Normal: use RT2</span>
                    <span class="config-desc">✅ Works — get AT + RT3. RT2 is now invalid.</span>
                </div>
                <div class="config-row">
                    <span class="config-key">Attack: replay RT2 after >3s</span>
                    <span class="config-desc">❌ Auth0 detects RT2 was already used. Revokes RT3 AND all future tokens. Both attacker and user are logged out.</span>
                </div>
                <div class="config-row">
                    <span class="config-key">Network retry: replay RT2 within 3s</span>
                    <span class="config-desc">✅ Allowed — treated as a network retry. New RT still issued.</span>
                </div>
            </div>
        </div>

        <a href="/refresh-token/rotating/start" class="btn btn-cyan">🔀 Start Rotating Demo →</a>
    `;
    res.send(shell(content, 'Rotating RT — Explanation'));
});

// ── Start ─────────────────────────────────────────────────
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
        client_id:     process.env.AUTH0_RT_ROTATING_CLIENT_ID,
        redirect_uri:  `${process.env.BASE_URL}/refresh-token/rotating/callback`,
        scope:         'openid profile email offline_access',
        audience:      process.env.AUTH0_AUDIENCE,
        state:         `${sessionId}:${state}`,
    });

    const authorizeURL = `https://${process.env.AUTH0_DOMAIN}/authorize?${params}`;

    const content = `
        <div class="explain-card">
            <h1>Step 1 — Login to Get Initial Tokens</h1>
            <span class="tag tag-cyan">Authorization Code Flow</span>
            <p>Same as non-rotating — we start with an Authorization Code login to get the first refresh token.</p>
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
                    client_id:     process.env.AUTH0_RT_ROTATING_CLIENT_ID,
                    redirect_uri:  `${process.env.BASE_URL}/refresh-token/rotating/callback`,
                    scope:         'openid profile email offline_access',
                    audience:      process.env.AUTH0_AUDIENCE,
                    state:         `${sessionId}:${state}`,
                })}
                <a href="${authorizeURL}" class="btn btn-cyan">🔐 Login with Auth0 →</a>
            </div>
        </div>
    `;
    res.send(shell(content, 'Rotating RT — Login'));
});

// ── Callback ──────────────────────────────────────────────
router.get('/callback', async (req, res) => {
    const { code, state: stateParam, error, error_description } = req.query;

    if (error) {
        return res.send(shell(`<div class="explain-card"><h1>❌ Auth0 Error</h1>
            <p style="color:#f87171">${error}: ${error_description}</p>
            <a href="/refresh-token/rotating" class="btn btn-ghost" style="margin-top:1rem">← Back</a>
        </div>`));
    }

    const [sessionId, state] = (stateParam || '').split(':');
    const session = sessions.get(sessionId);

    if (!session || session.state !== state) {
        return res.send(shell(`<div class="explain-card"><h1>❌ State mismatch</h1>
            <p style="color:#f87171">CSRF check failed.</p>
            <a href="/refresh-token/rotating" class="btn btn-ghost" style="margin-top:1rem">← Back</a>
        </div>`));
    }

    const tokenURL  = `https://${process.env.AUTH0_DOMAIN}/oauth/token`;
    const reqParams = {
        grant_type:    'authorization_code',
        code,
        redirect_uri:  `${process.env.BASE_URL}/refresh-token/rotating/callback`,
        client_id:     process.env.AUTH0_RT_ROTATING_CLIENT_ID,
        client_secret: process.env.AUTH0_RT_ROTATING_CLIENT_SECRET,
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
        session.tokens           = tokenResponse;
        session.rtIssuedAt       = Date.now();
        session.rtLastUsedAt     = Date.now();
        session.lastRefreshToken = null; // nothing invalidated yet
        sessions.set(sessionId, session);
    }

    const content = `
        <div class="explain-card">
            <h1>Step 2 — Initial Tokens Received</h1>
            <span class="tag tag-cyan">First RT in the family — RT1</span>
            <p>This is the first refresh token in the family. Every subsequent refresh will replace it with a new one.
            The family absolute clock starts now.</p>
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
                    <p>Auth0 did not return a refresh token. Check:</p>
                    <div class="config-box" style="margin-top:.75rem">
                        <div class="config-row"><span class="config-key">Grant type enabled?</span><span class="config-desc">Auth0 → your app → Settings → Advanced Settings → Grant Types → ✅ Refresh Token</span></div>
                        <div class="config-row"><span class="config-key">Rotation enabled?</span><span class="config-desc">Auth0 → your app → Settings → Refresh Token Rotation → ON</span></div>
                        <div class="config-row"><span class="config-key">Allow Offline Access?</span><span class="config-desc">Auth0 → APIs → your API → Settings → Allow Offline Access → ON</span></div>
                    </div>
                    <a href="/refresh-token/rotating/start" class="btn btn-cyan btn-sm" style="margin-top:.75rem">🔄 Try again →</a>
                </div>` : ''}

                ${hasRT ? `
                <div style="margin-top:1rem">
                    ${tokenCard('access_token',  tokenResponse.access_token,  'at0', 'at', 'Short-lived (30s)', decodeJWT(tokenResponse.access_token))}
                    ${tokenCard('id_token',      tokenResponse.id_token,      'it0', 'it', 'OIDC identity', decodeJWT(tokenResponse.id_token))}
                    ${tokenCard('refresh_token', tokenResponse.refresh_token, 'rt0', 'rt', '✅ RT1 — first in the family. Will be replaced on next refresh.')}
                    <div class="token-card">
                        <div class="token-card-header"><span class="token-card-name plain">Metadata</span></div>
                        <div class="token-card-body">
                            <div class="token-meta-row"><span class="token-meta-label">expires_in</span><span class="token-meta-val">${tokenResponse.expires_in}s</span></div>
                            <div class="token-meta-row"><span class="token-meta-label">token_type</span><span class="token-meta-val">${tokenResponse.token_type}</span></div>
                            <div class="token-meta-row"><span class="token-meta-label">scope</span><span class="token-meta-val">${tokenResponse.scope || 'not returned'}</span></div>
                        </div>
                    </div>
                    <a href="/refresh-token/rotating/dashboard?session=${sessionId}" class="btn btn-cyan" style="margin-top:.75rem">Go to Dashboard →</a>
                </div>` : ''}
            </div>
        </div>
    `;
    res.send(shell(content, 'Rotating RT — Callback'));
});

// ── Dashboard ─────────────────────────────────────────────
router.get('/dashboard', (req, res) => {
    const { session: sessionId } = req.query;
    const session = sessions.get(sessionId);
    if (!session?.tokens) return res.redirect('/refresh-token/rotating');

    const tokens   = session.tokens;
    const decoded  = decodeJWT(tokens.access_token);
    const atExp    = decoded?.payload?.exp || 0;
    const atIat    = decoded?.payload?.iat || 0;
    const atTTL    = atExp - atIat;

    const rtIssuedAt   = session.rtIssuedAt   || Date.now();
    const rtLastUsedAt = session.rtLastUsedAt || Date.now();

    const historyHTML = session.refreshHistory.length === 0
        ? '<div style="color:#475569;font-size:.78rem;padding:.5rem">No refreshes yet</div>'
        : session.refreshHistory.slice(0, 20).map(h => `
            <div class="history-row">
                <span class="history-time">${h.time}</span>
                <span class="${h.ok ? 'history-ok' : 'history-err'}">${h.ok ? '✅' : '❌'}</span>
                <span class="history-detail">${h.detail}</span>
            </div>`).join('');

    const content = `
        <div class="explain-card">
            <h1>🔀 Rotating RT Dashboard</h1>
            <span class="tag tag-cyan">New RT each time</span>
            <p>Every refresh issues a new RT and invalidates the old one. The absolute clock tracks the whole family —
            even though you get new RTs, the 120s ceiling from login never resets.
            After your first refresh, try the <strong>Reuse Attack</strong> to see what happens when an old RT is replayed.</p>
            <a href="/refresh-token/rotating" class="btn btn-ghost btn-sm">← Explanation</a>
        </div>

        <!-- Three timers -->
        <div class="timers-grid">
            <div class="timer-card" style="background:${ACCENT_LIGHT};border:1px solid ${ACCENT_BORDER}">
                <div class="timer-label" style="color:${ACCENT_TEXT}">⏱ Access Token</div>
                <div class="timer-value ok" id="at-val">--:--</div>
                <div class="timer-sub" id="at-sub">30s lifetime · resets on refresh</div>
                <div class="timer-bar-bg"><div class="timer-bar" id="at-bar" style="background:${ACCENT};width:100%"></div></div>
            </div>
            <div class="timer-card" style="background:rgba(220,38,38,.06);border:1px solid rgba(220,38,38,.2)">
                <div class="timer-label" style="color:#f87171">🔄 RT Idle Clock</div>
                <div class="timer-value ok" id="idle-val">01:00</div>
                <div class="timer-sub" id="idle-sub">60s · resets on each exchange</div>
                <div class="timer-bar-bg"><div class="timer-bar" id="idle-bar" style="background:#f87171;width:100%"></div></div>
            </div>
            <div class="timer-card" style="background:rgba(220,38,38,.06);border:1px solid rgba(220,38,38,.2)">
                <div class="timer-label" style="color:#f87171">⏳ Family Absolute Clock</div>
                <div class="timer-value ok" id="abs-val">02:00</div>
                <div class="timer-sub" id="abs-sub">120s · tracks ENTIRE family · never resets</div>
                <div class="timer-bar-bg"><div class="timer-bar" id="abs-bar" style="background:#f87171;width:100%"></div></div>
            </div>
        </div>

        <div style="display:flex;gap:1rem;margin-bottom:1.25rem;flex-wrap:wrap">
            <button class="btn btn-cyan" onclick="doRefresh()">♻️ Refresh Token Now</button>
            <button class="btn btn-red btn-sm" id="attack-btn" onclick="doReuseAttack()" disabled title="Do one refresh first">
                ⚔️ Simulate Reuse Attack
            </button>
        </div>

        <!-- Current tokens -->
        <div class="step-card">
            <div class="step-header">
                <div class="step-number done" style="background:${ACCENT}">→</div>
                <div><div class="step-title">Current Tokens</div>
                <div class="step-subtitle">RT changes on EVERY refresh</div></div>
            </div>
            <div class="step-body" id="current-tokens">
                ${tokenCard('access_token',  tokens.access_token,  'at-cur', 'at', 'Short-lived (30s)', decoded)}
                ${tokenCard('id_token',      tokens.id_token,      'it-cur', 'it', 'OIDC identity', decodeJWT(tokens.id_token))}
                ${tokens.refresh_token ? tokenCard('refresh_token', tokens.refresh_token, 'rt-cur', 'rt', '🔀 This value will CHANGE after next refresh — the current RT is one-time use') : '<div class="error-card"><div class="error-card-title">❌ No refresh token</div><p>offline_access not granted or Refresh Token grant type not enabled.</p></div>'}
            </div>
        </div>

        <!-- Refresh result -->
        <div id="refresh-result"></div>

        <!-- Reuse attack -->
        <div class="step-card">
            <div class="step-header">
                <div class="step-number" style="background:#DC2626">⚔️</div>
                <div><div class="step-title">Reuse Detection Demo</div>
                <div class="step-subtitle">Replay an already-used RT to trigger revocation</div></div>
            </div>
            <div class="step-body">
                <p>After doing at least one refresh, click the button to deliberately replay the <em>previous</em> (now invalidated) RT.
                Auth0 detects this as a potential theft and revokes the entire token family.</p>
                <div class="attack-card">
                    <div class="attack-card-title">🚨 What happens when reuse is detected</div>
                    <p style="color:var(--text-muted);font-size:.85rem;line-height:1.65">
                        Auth0 invalidates every RT in the family — including the current valid one.
                        Both the attacker and the legitimate user lose access immediately.
                        A full re-login is required. This is intentional — it's impossible for Auth0
                        to know who the legitimate user is, so everyone is logged out as a precaution.
                        The 3s reuse interval exists for network retries only.
                    </p>
                </div>
                <div id="attack-result" style="margin-top:1rem"></div>
            </div>
        </div>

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

            const atLeft = atExp - now;
            document.getElementById('at-val').textContent = fmt(atLeft);
            document.getElementById('at-bar').style.width = Math.max(0,(atLeft/atTTL)*100) + '%';
            if (atLeft <= 0) {
                document.getElementById('at-val').className = 'timer-value urgent';
                document.getElementById('at-bar').style.background = '#DC2626';
                document.getElementById('at-sub').textContent = '⛔ EXPIRED';
            } else if (atLeft <= 8) {
                document.getElementById('at-val').className = 'timer-value urgent';
                document.getElementById('at-bar').style.background = '#DC2626';
                document.getElementById('at-sub').textContent = '🚨 Expiring NOW!';
            } else if (atLeft <= 20) {
                document.getElementById('at-val').className = 'timer-value warn';
                document.getElementById('at-bar').style.background = '#D97706';
                document.getElementById('at-sub').textContent = '⚠️ Expiring soon';
            } else {
                document.getElementById('at-val').className = 'timer-value ok';
                document.getElementById('at-bar').style.background = ACCENT;
                document.getElementById('at-sub').textContent = '✅ Valid · 30s lifetime';
            }

            const idleLeft = RT_IDLE - (now - rtLastUsed);
            document.getElementById('idle-val').textContent = fmt(idleLeft);
            document.getElementById('idle-bar').style.width = Math.max(0,(idleLeft/RT_IDLE)*100) + '%';
            if (idleLeft <= 0) {
                document.getElementById('idle-val').className = 'timer-value urgent';
                document.getElementById('idle-sub').textContent = '💀 IDLE EXPIRED — must re-login';
            } else if (idleLeft <= 15) {
                document.getElementById('idle-val').className = 'timer-value urgent';
                document.getElementById('idle-sub').textContent = '🚨 Idle almost zero — refresh now!';
            } else if (idleLeft <= 30) {
                document.getElementById('idle-val').className = 'timer-value warn';
                document.getElementById('idle-sub').textContent = '⚠️ Getting idle';
            } else {
                document.getElementById('idle-val').className = 'timer-value ok';
                document.getElementById('idle-sub').textContent = '✅ Active · resets on exchange';
            }

            const absLeft = RT_ABS - (now - rtIssued);
            document.getElementById('abs-val').textContent = fmt(absLeft);
            document.getElementById('abs-bar').style.width = Math.max(0,(absLeft/RT_ABS)*100) + '%';
            if (absLeft <= 0) {
                document.getElementById('abs-val').className = 'timer-value urgent';
                document.getElementById('abs-sub').textContent = '💀 FAMILY EXPIRED — all RTs dead · must re-login';
            } else if (absLeft <= 15) {
                document.getElementById('abs-val').className = 'timer-value urgent';
                document.getElementById('abs-sub').textContent = '🚨 Almost at 120s ceiling!';
            } else if (absLeft <= 40) {
                document.getElementById('abs-val').className = 'timer-value warn';
                document.getElementById('abs-sub').textContent = '⚠️ Family approaching ceiling';
            } else {
                document.getElementById('abs-val').className = 'timer-value ok';
                document.getElementById('abs-sub').textContent = '✅ Family valid · never resets';
            }
        }

        setInterval(tick, 1000);
        tick();

        async function doRefresh() {
            refreshCount++;
            const res  = await fetch('/refresh-token/rotating/do-refresh?session=${sessionId}');
            const data = await res.json();
            const resultEl  = document.getElementById('refresh-result');
            const historyEl = document.getElementById('history-log');
            const now = new Date().toLocaleTimeString();

            if (data.error) {
                resultEl.innerHTML = renderError(data);
                historyEl.innerHTML = '<div class="history-row"><span class="history-time">'+now+'</span><span class="history-err">❌</span><span class="history-detail">'+data.error+': '+(data.error_description||'')+'</span></div>' + historyEl.innerHTML;
                return;
            }

            rtLastUsed = Math.floor(Date.now()/1000);
            const p = parseJWT(data.access_token);
            if (p) { atExp = p.exp; atTTL = p.exp - p.iat; }

            document.getElementById('attack-btn').removeAttribute('disabled');
            resultEl.innerHTML = data.html;
            historyEl.innerHTML = '<div class="history-row"><span class="history-time">'+now+'</span><span class="history-ok">✅</span><span class="history-detail">Refresh #'+refreshCount+' — new AT + NEW RT (old RT now invalid)</span></div>' + historyEl.innerHTML;
        }

        async function doReuseAttack() {
            const res  = await fetch('/refresh-token/rotating/reuse-attack?session=${sessionId}');
            const data = await res.json();
            const historyEl = document.getElementById('history-log');
            const now = new Date().toLocaleTimeString();

            historyEl.innerHTML = '<div class="history-row"><span class="history-time">'+now+'</span><span class="history-err">⚔️</span><span class="history-detail">Reuse attack — old RT replayed → '+(data.error||'unknown')+'</span></div>' + historyEl.innerHTML;

            document.getElementById('attack-result').innerHTML =
                '<div class="error-card"><div class="error-card-title">⚔️ Reuse Attack Result</div>' +
                data.reqHTML +
                data.resHTML +
                '<p style="color:var(--text-muted);font-size:.85rem;margin-top:.75rem">' +
                (data.error === 'invalid_grant'
                    ? '✅ Auth0 detected reuse of an already-used RT. The entire token family has been revoked. Both attacker and legitimate user are now logged out.'
                    : 'Unexpected response — see above.') +
                '</p>' +
                '<a href="/refresh-token/rotating/start" class="btn btn-ghost btn-sm" style="margin-top:.75rem">← Login again</a>' +
                '</div>';
        }

        function renderError(data) {
            const now     = Math.floor(Date.now()/1000);
            const idleSec = now - rtLastUsed;
            const absSec  = now - rtIssued;
            let clock = '', explain = '';

            if (data.error === 'no_refresh_token') {
                return '<div class="error-card"><div class="error-card-title">❌ No Refresh Token</div>' +
                    '<p>'+(data.error_description||'')+'</p>' +
                    (data.checklist ? '<div class="config-box" style="margin-top:.75rem">'+data.checklist.map(c=>'<div class="config-row"><span class="config-key">'+c.k+'</span><span class="config-desc">'+c.v+'</span></div>').join('')+'</div>' : '') +
                    '<a href="/refresh-token/rotating/start" class="btn btn-cyan btn-sm" style="margin-top:.75rem">🔐 Try again →</a></div>';
            }

            if (data.error === 'invalid_grant') {
                if (absSec >= RT_ABS - 2) {
                    clock   = '⏳ Family absolute clock hit 120s';
                    explain = 'The 120s family absolute lifetime was reached. Even though you were getting new RTs on each refresh, they all shared the same family clock from the original login. A full re-login is required.';
                } else if (idleSec >= RT_IDLE - 2) {
                    clock   = '🔄 Idle clock hit 60s';
                    explain = 'The current RT was not used for 60 consecutive seconds and expired due to inactivity.';
                } else {
                    clock   = '❓ RT invalid or revoked';
                    explain = 'The RT was rejected — possibly Reuse Detection triggered, the user changed password, or the RT was manually revoked.';
                }
            }

            return '<div class="error-card"><div class="error-card-title">❌ '+data.error+(clock?' · '+clock:'')+'</div>' +
                '<p>'+explain+'</p>' +
                '<div class="config-box" style="margin:.75rem 0"><div class="config-box-title">Clock diagnostics</div>' +
                '<div class="config-row"><span class="config-key">Idle elapsed</span><span class="config-val">'+idleSec+'s</span><span class="config-desc">Limit 60s</span></div>' +
                '<div class="config-row"><span class="config-key">Family absolute elapsed</span><span class="config-val">'+absSec+'s</span><span class="config-desc">Limit 120s — entire family</span></div>' +
                '</div>' +
                (data.raw ? '<div class="err-box"><span class="box-label">← Auth0 Response</span><pre>'+JSON.stringify(data.raw,null,2)+'</pre></div>' : '') +
                '<a href="/refresh-token/rotating/start" class="btn btn-cyan btn-sm" style="margin-top:.75rem">🔐 Login again →</a></div>';
        }

        function parseJWT(t) {
            try { return JSON.parse(atob(t.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))); }
            catch { return null; }
        }
    `;

    res.send(makeShell(ACCENT, 'Rotating RT', `/refresh-token/rotating/logout?session=${sessionId}`)(content, 'Rotating RT Dashboard', extraScript));
});

// ── Do refresh ────────────────────────────────────────────
router.get('/do-refresh', async (req, res) => {
    const { session: sessionId } = req.query;
    const session = sessions.get(sessionId);
    if (!session?.tokens) return res.json({ error: 'session_expired', error_description: 'Session not found' });

    if (!session.tokens.refresh_token) {
        return res.json({
            error: 'no_refresh_token',
            error_description: 'Auth0 did not issue a refresh token during login.',
            checklist: [
                { k: 'Grant type enabled?',    v: 'Auth0 → your app → Advanced Settings → Grant Types → ✅ Refresh Token' },
                { k: 'Rotation enabled?',       v: 'Auth0 → your app → Settings → Refresh Token Rotation → ON' },
                { k: 'offline_access allowed?', v: 'Auth0 → APIs → your API → Settings → Allow Offline Access → ON' },
            ]
        });
    }

    const tokenURL  = `https://${process.env.AUTH0_DOMAIN}/oauth/token`;
    const reqParams = {
        grant_type:    'refresh_token',
        refresh_token: session.tokens.refresh_token,
        client_id:     process.env.AUTH0_RT_ROTATING_CLIENT_ID,
        client_secret: process.env.AUTH0_RT_ROTATING_CLIENT_SECRET,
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

    const oldRT    = session.tokens.refresh_token;
    const newRT    = tokenResponse.refresh_token || oldRT;
    const rtChanged = newRT !== oldRT;

    // store old RT for reuse attack
    session.lastRefreshToken = oldRT;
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
                            <div class="compare-col-header">Before — old tokens</div>
                            <div class="compare-col-body">
                                <div class="token-meta-row"><span class="token-meta-label">access_token</span><span class="token-meta-val" style="color:#f87171">❌ was expiring</span></div>
                                <div class="token-meta-row"><span class="token-meta-label">refresh_token</span><span class="token-meta-val">${oldRT.slice(0,24)}...</span></div>
                                <div class="token-meta-row" style="margin-top:.5rem"><span class="token-meta-val" style="color:#f87171;font-size:.75rem">↑ This RT is now DEAD — cannot be used again</span></div>
                            </div>
                        </div>
                        <div class="compare-col col-new">
                            <div class="compare-col-header">After — new tokens</div>
                            <div class="compare-col-body">
                                <div class="token-meta-row"><span class="token-meta-label">access_token</span><span class="token-meta-val" style="color:#34d399">✅ fresh 30s</span></div>
                                <div class="token-meta-row"><span class="token-meta-label">refresh_token</span><span class="token-meta-val">${newRT.slice(0,24)}...</span></div>
                                <div class="token-meta-row" style="margin-top:.5rem"><span class="token-meta-val" style="color:#34d399;font-size:.75rem">↑ Brand new RT — one-time use</span></div>
                            </div>
                        </div>
                    </div>
                    <div style="margin-top:.75rem">
                        ${rtChanged
                            ? `<span class="rt-diff">🔀 New RT issued — old RT <code>${oldRT.slice(0,16)}...</code> is now ❌ INVALID. If replayed → reuse attack detected.</span>`
                            : `<span style="color:#fbbf24">⚠️ RT did not change — check that rotation is enabled in Auth0</span>`
                        }
                    </div>
                </div>
            </div>
        </div>`;

    res.json({ access_token: tokenResponse.access_token, html: comparisonHTML });
});

// ── Reuse attack ──────────────────────────────────────────
router.get('/reuse-attack', async (req, res) => {
    const { session: sessionId } = req.query;
    const session = sessions.get(sessionId);

    if (!session?.lastRefreshToken) {
        return res.json({ error: 'no_old_rt', error_description: 'Do at least one refresh first to generate an invalidated RT', reqHTML: '', resHTML: '' });
    }

    const tokenURL  = `https://${process.env.AUTH0_DOMAIN}/oauth/token`;
    const reqParams = {
        grant_type:    'refresh_token',
        refresh_token: session.lastRefreshToken, // deliberately old/dead RT
        client_id:     process.env.AUTH0_RT_ROTATING_CLIENT_ID,
        client_secret: process.env.AUTH0_RT_ROTATING_CLIENT_SECRET,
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
        return res.json({ error: 'network_error', reqHTML: '', resHTML: '' });
    }

    res.json({
        ...tokenResponse,
        reqHTML: renderRequest(tokenURL, reqParams, ['client_secret']),
        resHTML: renderResponse(tokenResponse, !!tokenResponse.error),
    });
});

// ── Logout ────────────────────────────────────────────────
router.get('/logout', (req, res) => {
    const { session: sessionId } = req.query;
    if (sessionId) sessions.delete(sessionId);

    const returnTo  = `${process.env.BASE_URL}/refresh-token/rotating/logged-out`;
    const logoutURL = `https://${process.env.AUTH0_DOMAIN}/v2/logout?${new URLSearchParams({
        client_id: process.env.AUTH0_RT_ROTATING_CLIENT_ID,
        returnTo,
    })}`;

    res.redirect(logoutURL);
});

router.get('/logged-out', (req, res) => {
    const content = `
        <div class="explain-card">
            <h1>✅ Logged Out</h1>
            <span class="tag tag-cyan">Rotating RT</span>
            <p>Session and token family cleared.</p>
            <div style="display:flex;gap:1rem;margin-top:1rem;flex-wrap:wrap">
                <a href="/refresh-token/rotating/start" class="btn btn-cyan">🔀 Try again</a>
                <a href="/refresh-token/non-rotating" class="btn btn-purple">🔄 Try Non-Rotating RT</a>
                <a href="/" class="btn btn-ghost">← All flows</a>
            </div>
        </div>`;
    res.send(shell(content, 'Rotating RT — Logged Out'));
});
