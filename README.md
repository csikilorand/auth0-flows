# Auth0 Flows Demo

An interactive, self-hosted demo app that walks through the most common OAuth 2.0 / OpenID Connect flows using a free Auth0 tenant. Each flow runs in its own isolated Docker container, spun up on demand from a central homepage.

---

## Flows Covered

| Flow | Description |
|---|---|
| Authorization Code | Standard server-side OAuth flow |
| Authorization Code + PKCE | Authorization Code with Proof Key for Code Exchange — for public clients |
| Implicit | Legacy browser-based flow (included for educational purposes) |
| Client Credentials | Machine-to-machine flow, no user involved |
| Device Code | For devices with limited input capability |
| Refresh Token (non-rotating) | Exchanging a refresh token for a new access token |
| Refresh Token (rotating) | Same as above but the refresh token is replaced on every use |

---

## Architecture

```
User visits homepage
       ↓
Homepage container (always running)
       ↓  user clicks a flow
Docker daemon spins up that flow's container on demand
       ↓
Nginx routes traffic to the container
```

- **Homepage** — central hub, always running, manages flow containers via Docker socket
- **Flow containers** — each OAuth flow runs in its own isolated JS container, started on demand
- **Nginx** — handles routing and SSL termination
- All containers share a Docker network (`flownet`)

---

## Tech Stack

- **Runtime:** Node.js (JavaScript) for all containers
- **Auth provider:** Auth0 (free tenant)
- **Containerization:** Docker + Docker Compose
- **Reverse proxy:** Nginx

---

## Prerequisites

- Docker and Docker Compose installed
- A free [Auth0](https://auth0.com) account and tenant
- A domain name pointed to your server (see Configuration below)

---

## Getting Started

### 1. Clone the repo

```bash
git clone https://github.com/csikilorand/auth0-flows-demo.git
cd auth0-flows-demo
```

### 2. Configure environment variables

Copy the example env file and fill in your Auth0 credentials:

```bash
cp .env.example .env
nano .env
```

```env
AUTH0_DOMAIN=your-tenant.auth0.com
AUTH0_CLIENT_ID=your-client-id
AUTH0_CLIENT_SECRET=your-client-secret
AUTH0_AUDIENCE=your-api-audience
```

### 3. Configure Nginx

Open `nginx/default.conf` and replace the placeholder with your actual domain:

```nginx
# Find this line:
server_name YOUR_DOMAIN;

# Replace with your domain, e.g:
server_name flows.yourdomain.com;
```

### 4. Update Auth0 Callback URLs

In your Auth0 dashboard, add your domain to the allowed callback URLs for each application, e.g:

```
https://flows.yourdomain.com/callback
```

### 5. Start the app

```bash
docker compose up -d
```

The homepage will be available at `https://YOUR_DOMAIN`. From there you can launch any OAuth flow directly from the UI.

---

## Project Structure

```
auth0-flows-demo/
├── homepage/                  # Main landing page + container orchestration
├── authorization-code/        # Authorization Code flow
├── authorization-code-pkce/   # Authorization Code + PKCE flow
├── implicit/                  # Implicit flow
├── client-credentials/        # Client Credentials flow
├── device-code/               # Device Code flow
├── refresh-token/             # Refresh Token flow (rotating + non-rotating)
├── nginx/
│   └── default.conf           # Reverse proxy config (update YOUR_DOMAIN)
├── docker-compose.yml
└── .env                       # Not committed — see .env.example
```

---

## Notes

- Flow containers use Docker Compose `profiles: [flows]` so they are **not started automatically** — the homepage starts them on demand via the Docker socket
- The Refresh Token flow includes two variants: **rotating** and **non-rotating** refresh tokens, demonstrating the security difference between them
- This project uses a **free Auth0 tenant** — no paid plan required

---

## License

MIT
