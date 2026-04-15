import express from 'express';
import Docker from 'dockerode';

const app = express();
const docker = new Docker({ socketPath: '/var/run/docker.sock' });

// ── Flow definitions ─────────────────────────────────────
const flows = [
    {
        id: 'authorization-code',
        name: 'Authorization Code',
        port: 3001,
        containerName: 'auth0-flows-authorization-code-1',
        description: 'The most common OAuth flow. Used for server-side web apps where a backend can securely store a client secret.',
        usedFor: 'Server-side web apps',
        color: '#4F46E5'
    },
    {
        id: 'authorization-code-pkce',
        name: 'Authorization Code + PKCE',
        port: 3002,
        containerName: 'auth0-flows-authorization-code-pkce-1',
        description: 'Like Authorization Code but without a client secret. A code challenge replaces the secret — safe for SPAs and mobile apps.',
        usedFor: 'SPAs & mobile apps',
        color: '#0891B2'
    },
    {
        id: 'client-credentials',
        name: 'Client Credentials',
        port: 3003,
        containerName: 'auth0-flows-client-credentials-1',
        description: 'Machine to machine flow. No user involved — your app authenticates as itself to call APIs.',
        usedFor: 'Machine to machine / APIs',
        color: '#059669'
    },
    {
        id: 'device-code',
        name: 'Device Code',
        port: 3004,
        containerName: 'auth0-flows-device-code-1',
        description: 'For devices with no browser or limited input — like Smart TVs or CLIs. The user authenticates on a separate device.',
        usedFor: 'CLIs, Smart TVs, IoT',
        color: '#D97706'
    },
    {
        id: 'implicit',
        name: 'Implicit',
        port: 3005,
        containerName: 'auth0-flows-implicit-1',
        description: 'Deprecated flow where tokens are returned directly in the URL fragment. Built for old SPAs with no backend. Replaced by PKCE — implemented here for learning only.',
        usedFor: 'Legacy SPAs (deprecated)',
        color: '#DC2626',
        deprecated: true
    },
    {
        id: 'refresh-token',
        name: 'Refresh Token',
        port: 3006,
        containerName: 'auth0-flows-refresh-token-1',
        description: 'Not a standalone flow — works alongside Authorization Code or PKCE. Exchanges a long-lived refresh token for a new access token without the user logging in again.',
        usedFor: 'Any flow needing token renewal',
        color: '#7C3AED'
    }
];

// ── Helper: get container status ─────────────────────────
async function getContainerStatus(containerName) {
    try {
        const container = docker.getContainer(containerName);
        const info = await container.inspect();
        return info.State.Status;
    } catch (e) {
        return 'not_found';
    }
}

// ── Helper: start a container ────────────────────────────
async function startContainer(containerName) {
    try {
        const container = docker.getContainer(containerName);
        await container.start();
        return true;
    } catch (e) {
        console.error(`Failed to start ${containerName}:`, e.message);
        return false;
    }
}

// ── Helper: stop a container ─────────────────────────────
async function stopContainer(containerName) {
    try {
        const container = docker.getContainer(containerName);
        await container.stop();
        return true;
    } catch (e) {
        console.error(`Failed to stop ${containerName}:`, e.message);
        return false;
    }
}

// ── Helper: wait until container is running ──────────────
async function waitUntilRunning(containerName, maxWait = 15000) {
    const interval = 500;
    let waited = 0;
    while (waited < maxWait) {
        const status = await getContainerStatus(containerName);
        if (status === 'running') return true;
        await new Promise(r => setTimeout(r, interval));
        waited += interval;
    }
    return false;
}

// ── Render homepage ──────────────────────────────────────
app.get('/', async (req, res) => {
    const statuses = await Promise.all(
        flows.map(async f => ({
            ...f,
            status: await getContainerStatus(f.containerName)
        }))
    );

    const cards = statuses.map(f => `
        <div class="card ${f.deprecated ? 'deprecated' : ''}">
            <div class="card-header" style="background: ${f.color}">
                <div class="header-badges">
                    <span class="badge ${f.status === 'running' ? 'badge-running' : 'badge-stopped'}">
                        ${f.status === 'running' ? '● Running' : '○ Stopped'}
                    </span>
                    ${f.deprecated ? '<span class="badge badge-deprecated">Deprecated</span>' : ''}
                </div>
                <h2>${f.name}</h2>
                <p class="used-for">Used for: ${f.usedFor}</p>
            </div>
            <div class="card-body">
                <p>${f.description}</p>
                <div class="actions">
                    <a href="/launch/${f.id}" class="btn btn-primary">
                        ${f.status === 'running' ? 'Open →' : 'Start & Open →'}
                    </a>
                    ${f.status === 'running' ? `
                    <a href="/stop/${f.id}" class="btn btn-danger">Stop</a>
                    ` : ''}
                </div>
            </div>
        </div>
    `).join('');

    res.send(`<!DOCTYPE html>
<html lang="en" data-theme="dark">
<head>
    <meta charset="UTF-8"/>
    <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
    <title>Auth0 OAuth Flows</title>
    <style>
        :root[data-theme="dark"] {
            --bg: #0f172a;
            --surface: #1e293b;
            --text: #e2e8f0;
            --text-muted: #94a3b8;
            --border: #334155;
            --toggle-bg: #334155;
            --shadow: rgba(0,0,0,0.3);
        }
        :root[data-theme="light"] {
            --bg: #f1f5f9;
            --surface: #ffffff;
            --text: #0f172a;
            --text-muted: #64748b;
            --border: #e2e8f0;
            --toggle-bg: #e2e8f0;
            --shadow: rgba(0,0,0,0.1);
        }

        * { box-sizing: border-box; margin: 0; padding: 0; }

        body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
            background: var(--bg);
            color: var(--text);
            min-height: 100vh;
            transition: background 0.3s, color 0.3s;
        }

        /* ── Top bar ── */
        .top-bar {
            display: flex;
            justify-content: flex-end;
            padding: 1rem 2rem;
        }

        .theme-toggle {
            background: var(--toggle-bg);
            border: none;
            border-radius: 999px;
            padding: 0.4rem 1rem;
            cursor: pointer;
            font-size: 0.85rem;
            font-weight: 600;
            color: var(--text);
            display: flex;
            align-items: center;
            gap: 0.4rem;
            transition: background 0.3s, color 0.3s, opacity 0.2s;
        }

        .theme-toggle:hover { opacity: 0.8; }

        /* ── Header ── */
        header { padding: 0.5rem 2rem 2rem; text-align: center; }
        header h1 { font-size: 2.5rem; font-weight: 700; }
        header p { margin-top: 0.75rem; color: var(--text-muted); font-size: 1.05rem; }

        /* ── Grid ── */
        .grid {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
            gap: 1.5rem;
            padding: 1rem 2rem 2rem;
            max-width: 1200px;
            margin: 0 auto;
        }

        /* ── Card ── */
        .card {
            background: var(--surface);
            border-radius: 12px;
            overflow: hidden;
            box-shadow: 0 4px 20px var(--shadow);
            border: 1px solid var(--border);
            transition: transform 0.2s, box-shadow 0.2s;
        }

        .card:hover { transform: translateY(-4px); box-shadow: 0 8px 30px var(--shadow); }
        .card.deprecated { opacity: 0.82; }

        .card-header { padding: 1.25rem 1.5rem; }
        .card-header h2 { font-size: 1.2rem; font-weight: 700; color: #fff; margin-top: 1.1rem; }
        .card-header .used-for { font-size: 0.78rem; color: rgba(255,255,255,0.7); margin-top: 0.2rem; }

        .card-body { padding: 1.25rem 1.5rem; }
        .card-body p { color: var(--text-muted); font-size: 0.9rem; line-height: 1.6; }

        /* ── Actions ── */
        .actions { margin-top: 1.25rem; display: flex; gap: 0.75rem; }

        .btn {
            padding: 0.55rem 1.1rem;
            border-radius: 6px;
            text-decoration: none;
            font-size: 0.85rem;
            font-weight: 600;
            transition: opacity 0.2s;
        }

        .btn:hover { opacity: 0.85; }
        .btn-primary { background: #4F46E5; color: white; }
        .btn-danger { background: #DC2626; color: white; }

        /* ── Badges ── */
        .header-badges { display: flex; gap: 0.5rem; }

        .badge {
            display: inline-block;
            font-size: 0.72rem;
            padding: 0.2rem 0.55rem;
            border-radius: 999px;
            font-weight: 600;
        }

        .badge-running { background: rgba(16,185,129,0.25); color: #10B981; }
        .badge-stopped { background: rgba(255,255,255,0.15); color: rgba(255,255,255,0.75); }
        .badge-deprecated { background: rgba(220,38,38,0.3); color: #FCA5A5; }

        /* ── Footer ── */
        footer {
            text-align: center;
            padding: 2rem;
            color: var(--text-muted);
            font-size: 0.85rem;
            border-top: 1px solid var(--border);
            margin-top: 1rem;
        }
    </style>
</head>
<body>
    <div class="top-bar">
        <button class="theme-toggle" onclick="toggleTheme()" id="themeBtn">☀️ Light mode</button>
    </div>

    <header>
        <h1>🔐 Auth0 OAuth Flows</h1>
        <p>Learn and explore each OAuth 2.0 flow hands-on — all token endpoint calls are made manually.</p>
    </header>

    <div class="grid">${cards}</div>

    <footer>Each flow runs in its own Docker container · Click "Start & Open" to spin one up</footer>

    <script>
        // Restore saved theme on load
        const saved = localStorage.getItem('theme') || 'dark';
        setTheme(saved);

        function setTheme(theme) {
            document.documentElement.setAttribute('data-theme', theme);
            document.getElementById('themeBtn').textContent =
                theme === 'dark' ? '☀️ Light mode' : '🌙 Dark mode';
            localStorage.setItem('theme', theme);
        }

        function toggleTheme() {
            const current = document.documentElement.getAttribute('data-theme');
            setTheme(current === 'dark' ? 'light' : 'dark');
        }
    </script>
</body>
</html>`);
});

// ── Launch a flow ─────────────────────────────────────────
app.get('/launch/:id', async (req, res) => {
    const flow = flows.find(f => f.id === req.params.id);
    if (!flow) return res.status(404).send('Flow not found');

    const status = await getContainerStatus(flow.containerName);

    if (status !== 'running') {
        await startContainer(flow.containerName);
        res.send(`<!DOCTYPE html>
<html><head><meta charset="UTF-8"/>
<title>Starting ${flow.name}...</title>
<style>
    body { font-family: sans-serif; background: #0f172a; color: #e2e8f0; display: flex; align-items: center; justify-content: center; height: 100vh; flex-direction: column; gap: 1rem; }
    .spinner { width: 40px; height: 40px; border: 4px solid #334155; border-top-color: ${flow.color}; border-radius: 50%; animation: spin 0.8s linear infinite; }
    @keyframes spin { to { transform: rotate(360deg); } }
    h2 { color: #f8fafc; }
    p { color: #94a3b8; }
</style>
<meta http-equiv="refresh" content="2;url=/wait/${flow.id}"/>
</head>
<body>
    <div class="spinner"></div>
    <h2>Starting ${flow.name}...</h2>
    <p>Spinning up the Docker container, hang tight.</p>
</body></html>`);
        return;
    }

    res.redirect(`/${flow.id}`);
});

// ── Wait for container then redirect ──────────────────────
app.get('/wait/:id', async (req, res) => {
    const flow = flows.find(f => f.id === req.params.id);
    if (!flow) return res.status(404).send('Flow not found');

    const ready = await waitUntilRunning(flow.containerName);

    if (ready) {
        res.redirect(`/${flow.id}`);
    } else {
        res.status(500).send(`
            <h2 style="font-family:sans-serif;color:#DC2626">Container failed to start</h2>
            <p>Check: docker logs ${flow.containerName}</p>
            <a href="/">← Back</a>
        `);
    }
});

// ── Stop a flow ───────────────────────────────────────────
app.get('/stop/:id', async (req, res) => {
    const flow = flows.find(f => f.id === req.params.id);
    if (!flow) return res.status(404).send('Flow not found');

    await stopContainer(flow.containerName);
    res.redirect('/');
});

app.listen(3000, () => console.log('Homepage running on port 3000'));