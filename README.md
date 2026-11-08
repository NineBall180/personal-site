# petersergay.com

Personal site built with [Astro](https://astro.build) + React, deployed to cPanel shared hosting over FTPS.

## Develop

Requires Node.js 22.23+.

```sh
npm install
npm run dev      # http://localhost:4321
npm run lint
npm run format
npm run build    # outputs static files to dist/
```

## Project layout

- `src/pages/`: each file is a route (`soul-tree.astro` → `/soul-tree/`)
- `src/styles/global.scss`: global styles and shared design tokens (colors, `--border-radius-*`). Component styles use `<style lang="scss">`.
- `src/components/`: React components; mount them in a page with `client:only="react"` for fully interactive apps
- `src/layouts/Layout.astro`: shared `<head>` and nav
- `public/`: copied as-is to the site root (`.htaccess`, `robots.txt`, favicon)

## Adding an interactive app

1. Build it as a React component in `src/components/MyApp.tsx`.
2. Create `src/pages/my-app.astro` that renders `<MyApp client:only="react" />` inside `Layout`.
3. Push to `main`. It will be live at `petersergay.com/my-app/`.

## Deploying

Every push to `main` runs `.github/workflows/deploy.yml`, which lints, builds, and uploads `dist/` to `public_html` over FTPS. It needs these repository secrets (GitHub → Settings → Secrets and variables → Actions):

| Secret         | Value                                               |
| -------------- | --------------------------------------------------- |
| `FTP_SERVER`   | `mi3-cl9-its2.a2hosting.com` (matches the TLS cert) |
| `FTP_USERNAME` | FTP account whose directory is `public_html`        |
| `FTP_PASSWORD` | that account's password                             |
