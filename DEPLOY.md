# Deploy S.A.N.T.A as a public web app

The public web version is chat-only. It answers questions with S.A.N.T.A Core and the trained knowledge base. Desktop control (open apps, screenshots, clicks) stays in the local desktop app.

## 1. Run the public mode locally

```sh
SANTA_PUBLIC=1 SANTA_NO_OPEN=1 PORT=3000 bun run src/server.ts
```

Open `http://127.0.0.1:3000`. The server listens on `0.0.0.0` in public mode.

What public mode changes:
- Desktop routes (`/api/settings`, `/api/screenshot`, `/api/window`, `/api/act`, `/api/plan`) return 403.
- `/api/chat` answers with S.A.N.T.A Core and has a small rate limit (30 questions per minute per IP).
- The page hides Settings, the screen panel and desktop-only quick buttons.
- One server process serves many visitors. No window opens on the host.

## 2. Run with Docker

```sh
docker build -t santa-web .
docker run -d --name santa-web -p 3000:3000 santa-web
```

The image includes the trained knowledge base. Do not copy `.env` into the image.

## 3. Host it

Use any host that runs a Docker container or a Bun server, with a public HTTPS URL:

- **VPS (for example ScalaHosting with SPanel):** install Docker or Bun, copy the project, run the Docker command above behind HTTPS (Caddy or Nginx). Point your domain to the server.
- **Container platform:** connect the repository, use the included `Dockerfile`, set the port to the platform value (most platforms set `PORT`; the server reads it). Health check path: `/api/status`.

After deploy, open the public URL and ask `What is machine learning?`. It should answer in about a second.

## Limits

- S.A.N.T.A Core is a retrieval AI, not a large language model. It answers from its knowledge base and says when it does not know.
- No API key is needed. If you switch `SANTA_PROVIDER` to a cloud provider, keep that key in host environment variables only.
- Free hosts may sleep when idle, so the first question can be slow.
