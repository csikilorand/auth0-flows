import 'dotenv/config';
import express from 'express';
import { router as nonRotatingRouter } from './non-rotating-rt.js';
import { router as rotatingRouter }    from './rotating-rt.js';
import { styles, makeShell }           from './shared.js';

const app = express();
app.use(express.json());

// ── Mount sub-routers ─────────────────────────────────────
app.use('/refresh-token/non-rotating', nonRotatingRouter);
app.use('/refresh-token/rotating',     rotatingRouter);

// ── Mode selection homepage ───────────────────────────────
const shell = makeShell('#7C3AED', 'Refresh Token Flow');

app.get('/refresh-token', (req, res) => {
    const content = `
        <div class="explain-card">
            <h1>♻️ Refresh Token Flow</h1>
            <span class="tag tag-gray">Requires Auth Code or PKCE first</span>

            <p>Access tokens are short-lived (30s in this demo). Instead of making the user
            login again every 30 seconds, a <strong>refresh token</strong> silently exchanges
            for a new access token in the background. The user never sees this happening.</p>

            <p>There are two strategies — choose one to explore it fully, then try the other to compare.</p>

            <h3>How they differ</h3>
            <table class="diff-table">
                <thead><tr><th>Aspect</th><th style="color:#a78bfa">🔄 Non-Rotating</th><th style="color:#38bdf8">🔀 Rotating</th></tr></thead>
                <tbody>
                    <tr><td class="diff-label">RT after use</td><td class="diff-purple">Same RT forever</td><td class="diff-cyan">New RT every time</td></tr>
                    <tr><td class="diff-label">Old RT validity</td><td class="diff-purple">Still valid until expiry</td><td class="diff-cyan">Immediately dead</td></tr>
                    <tr><td class="diff-label">Stolen RT risk</td><td class="diff-purple">High — valid indefinitely</td><td class="diff-cyan">Low — 1 use only</td></tr>
                    <tr><td class="diff-label">Reuse Detection</td><td class="diff-purple">N/A</td><td class="diff-cyan">✅ Revokes all if replayed</td></tr>
                    <tr><td class="diff-label">Absolute clock</td><td class="diff-purple">Tracks the RT</td><td class="diff-cyan">Tracks the whole FAMILY</td></tr>
                    <tr><td class="diff-label">Auth0 app type</td><td class="diff-purple">Regular Web App · rotation OFF</td><td class="diff-cyan">Regular Web App · rotation ON</td></tr>
                </tbody>
            </table>

            <h3>Auth0 config active in both modes</h3>
            <div class="config-box" style="margin-top:.75rem">
                <div class="config-row">
                    <span class="config-key">Access Token Lifetime</span>
                    <span class="config-val">30s</span>
                    <span class="config-desc">Short so you can watch it expire live</span>
                </div>
                <div class="config-row">
                    <span class="config-key">RT Idle Lifetime</span>
                    <span class="config-val">60s</span>
                    <span class="config-desc">RT dies if unused for 60s — resets on each refresh</span>
                </div>
                <div class="config-row">
                    <span class="config-key">RT Absolute Lifetime</span>
                    <span class="config-val">120s</span>
                    <span class="config-desc">Hard ceiling — RT (or family) always dies 120s after login</span>
                </div>
                <div class="config-row">
                    <span class="config-key">Rotating: Reuse Interval</span>
                    <span class="config-val">3s</span>
                    <span class="config-desc">Same RT within 3s = network retry (ok). After 3s = reuse attack → all revoked</span>
                </div>
            </div>
        </div>

        <div class="mode-grid">
            <div class="mode-card">
                <div class="mode-card-header" style="background:#7C3AED">
                    <div class="mode-badge">Non-Rotating</div>
                    <h2>🔄 Same RT every time</h2>
                    <p>Simpler. Same RT reused on every refresh until it expires.</p>
                </div>
                <div class="mode-card-body">
                    <p>Each refresh gives you a new AT and returns the <strong>same RT</strong> you sent.
                    Watch both expiry clocks — idle resets, absolute never does.
                    Try the 3 expiry scenarios.</p>
                    <a href="/refresh-token/non-rotating" class="btn btn-purple">🔄 Explore Non-Rotating →</a>
                </div>
            </div>

            <div class="mode-card">
                <div class="mode-card-header" style="background:#0891B2">
                    <div class="mode-badge">Rotating</div>
                    <h2>🔀 New RT every time</h2>
                    <p>More secure. New RT issued on every refresh, old one immediately invalidated.</p>
                </div>
                <div class="mode-card-body">
                    <p>Each refresh gives you a new AT and a <strong>brand new RT</strong> — the old one is dead.
                    The family absolute clock never resets even with new RTs.
                    Try the Reuse Attack to see Auth0 revoke everything.</p>
                    <a href="/refresh-token/rotating" class="btn btn-cyan">🔀 Explore Rotating →</a>
                </div>
            </div>
        </div>
    `;

    res.send(shell(content, 'Refresh Token Flow — Choose Mode'));
});

app.listen(3006, () => console.log('Refresh Token flow running on port 3006'));
