# Real-World Setup and Operations Guide

This guide explains how to install the project, run its demo, connect a Windows printer, and prepare the pieces that would be needed for a real shop deployment.

> **Project status: demo / work in progress.** The current payment screen is a simulator, the application seeds demo printers and historical sample jobs, and physical print settings and completion handling still need work. Do not accept customer payments or rely on this version for production printing. The production-readiness section below lists the main gaps.

## 1. How the system is structured

```text
Customer phone / shop QR
        | HTTPS
        v
Web app (React) ---- Socket.IO live status
        | API requests
        v
API (Node.js / Express) ---- MongoDB
        | authorized job download and status polling
        v
Print Agent on the shop PC ---- Windows print spooler ---- Printer
```

- **Web app:** customer upload, print options, checkout screen, order status, and admin dashboard.
- **API:** validates uploads, calculates prices, stores jobs, assigns eligible online printers, and serves authorized PDF downloads.
- **MongoDB:** stores the shop, printer, job, event, admin, and payment-simulation records.
- **Print Agent:** runs on the shop PC, reports installed printers, polls for assigned work, downloads PDFs, and reports spooler status.
- **Local demo simulator:** when no physical agent is connected, the seeded demo printers can simulate a job and its progress. A simulated completion does not produce paper.

The current seed process creates one demo shop, three demo printers, an admin account if that email does not already exist, and 30 sample completed jobs dated over the previous seven days. Those records are for demonstrations and must not be treated as real customers, transactions, or output.

## 2. Requirements

For a local demonstration:

- Node.js LTS and npm
- MongoDB running locally, or a MongoDB Atlas database and a network connection
- Python 3 for the optional Print Agent
- Windows 10/11 and an installed printer driver for physical printing

For a hosted setup, use a web host for the built frontend, an always-on Node.js host for the API, MongoDB with access controls, HTTPS, and durable storage for uploaded PDFs. Keep the Print Agent on the shop's local Windows PC. The shop PC must be able to reach the API over HTTPS.

## 3. Configure MongoDB and the API

1. Start MongoDB locally, or create an Atlas database user and allow the API host's IP address in the Atlas network rules.
2. At the repository root, create a local file named `.env`. The root `.env` is ignored by Git; never commit real secrets.
3. Add the settings below and replace the example credentials and secrets before starting the app:

```env
NODE_ENV=development
PORT=4000
MONGODB_URI=mongodb://127.0.0.1:27017/smart_qr_printing
JWT_SECRET=replace-with-a-long-random-secret
CORS_ORIGIN=http://localhost:5173
PUBLIC_WEB_URL=http://localhost:5173
UPLOAD_DIR=./uploads
MAX_FILE_SIZE_MB=25
FILE_RETENTION_HOURS=24
ADMIN_EMAIL=owner@example.com
ADMIN_PASSWORD=replace-with-a-unique-password
PRINT_AGENT_SHARED_SECRET=replace-with-a-different-long-random-secret
```

For MongoDB Atlas, use the connection string provided by Atlas for `MONGODB_URI`. URL-encode special characters in the database username or password. Do not expose the database to all IP addresses for a public deployment.

`PUBLIC_WEB_URL` is the customer-facing web origin used when the shop QR code is generated. For an existing database, update the shop's stored `publicUrl` to the real customer-facing origin as well; changing the environment variable alone does not overwrite an existing shop record. `CORS_ORIGIN` must contain the web origin, without an API path. The default upload folder is relative to the API process working directory; production should set `UPLOAD_DIR` to an explicit persistent path.

The API reads its configuration from `.env` at the repository root or from the API process working directory. The Print Agent also reads its own `apps/print-agent/.env` and then the repository-root `.env`.

## 4. Install and start a local demo

Open three terminals at the repository root.

**Terminal 1 — install and seed:**

```powershell
npm install
npm.cmd run seed
```

Seeding is idempotent for the named sample records. The backend also runs the seed routine at startup. For the current demo, do not use seeded demo jobs or transactions as operational records.

**Terminal 2 — API:**

```powershell
npm.cmd run dev:api
```

The API should be available at `http://localhost:4000`. Check `http://localhost:4000/api/health` for a basic health response.

**Terminal 3 — web app:**

```powershell
npm.cmd run dev:web
```

Open `http://localhost:5173`. The default frontend API and Socket.IO addresses point to `http://localhost:4000`.

### Admin sign-in

Open `http://localhost:5173/admin/login` and use `ADMIN_EMAIL` and `ADMIN_PASSWORD` from `.env`. The seed routine creates the admin only if that email does not exist yet. Changing the environment password later does not reset an existing account's password.

From the dashboard:

- **Overview** shows sample and current job totals, output charts, and per-printer workload.
- **Print Jobs** shows orders and identifies seeded samples as **Demo history**.
- **Printers & Agent** lets you switch simulated printers online/offline and send a simulator test page.
- **Shop QR Code** displays the customer entry QR.
- The customer page begins at the QR start screen; customers scan or click through to upload.

The bKash-styled payment flow is a visual demo. It does not contact bKash or move money.

## 5. Connect a real printer through the Print Agent

Do this on the Windows PC physically connected to the shop's printer. First install the printer using its manufacturer driver and print a Windows test page. The application cannot repair a driver or a Windows spooler problem.

1. Confirm the API is running and reachable from the shop PC. For a different PC, `localhost` means that PC itself; use the API server's LAN address or public HTTPS domain instead.
2. In PowerShell, go to `apps/print-agent` and create the Python environment:

```powershell
cd apps/print-agent
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
Copy-Item .env.example .env
```

3. Edit `apps/print-agent/.env`:

```env
API_BASE_URL=https://api.your-shop-domain.example
AGENT_ID=shop-pc-01
AGENT_SECRET=use-the-same-value-as-PRINT_AGENT_SHARED_SECRET
POLL_INTERVAL_SECONDS=4
SIMULATION_MODE=false
PRINTER_COMMAND=
```

Use the API's real address for `API_BASE_URL`, with no trailing slash. `AGENT_ID` must identify this shop PC and should be unique if another agent is later supported. `AGENT_SECRET` must exactly match the API's `PRINT_AGENT_SHARED_SECRET`. Keep both secrets private.

4. Start the agent:

```powershell
python agent.py
```

Leave that process running while the shop accepts jobs. The agent sends printer heartbeats, then checks for work at the configured interval. Keep the PC awake, keep the printer online, and allow outbound HTTPS access to the API. On startup, confirm the expected physical printer appears in **Printers & Agent** with an online status. If it reports a simulated printer, stop and check `SIMULATION_MODE`, the `pywin32` install, and the Windows printer driver before submitting any real document.

The agent supports Windows printer discovery and spooler submission. `PRINTER_COMMAND` is an optional advanced command template; configure it only if the shop has a tested PDF print command. Do not put shell metacharacters or untrusted values in that setting.

## 6. Customer order flow

The intended customer flow is:

1. Scan the shop QR and open the customer page.
2. Upload a PDF and select pages, copies, color, and single- or double-sided printing.
3. Review the calculated price and continue to the payment screen.
4. In the demo, choose the simulated payment outcome. A successful simulation marks the payment verified and queues the job automatically.
5. The scheduler assigns the job to an eligible online printer using its active page load. If a recently reporting physical printer is available, it is preferred over simulated printers.
6. The customer sees the assigned printer and progress. A demo printer simulates completion; a physical printer reports that the job reached the Windows spooler.

Only use a disposable test PDF while validating the physical path. Confirm the printer, page range, copies, color mode, and duplex behavior at the shop before accepting customer documents.

## 7. What is still needed before real customer use

The repository is a working demo, not a finished point-of-sale or print production service. Important current limits include:

- **No real payment integration:** payment verification is simulated. Implement and verify an official merchant gateway, callback/signature validation, refunds, reconciliation, and failure handling before charging anyone.
- **Demo data is seeded on backend startup:** demo printers and historical sample jobs are inserted by `ensureSeeded()`. Separate development/demo seeding from production startup and remove or migrate sample records before operating with real customer data.
- **Print options need real-device validation:** the current Windows agent's physical path submits the PDF and copy count. Page selection, color mode, duplex, paper size, and printer-specific settings are not reliably applied by the agent yet. Verify or implement these settings before use.
- **Physical completion confirmation is incomplete:** the physical agent reports when the Windows spooler accepts a job. The app currently does not have a complete operator confirmation flow for verifying that paper came out and marking it collected/completed. The demo simulator can mark simulated jobs complete; that is not proof of a real print.
- **Single-shop / agent behavior:** the project is seeded for one shop. Multi-shop isolation, multiple-agent coordination, printer reservation, and duplicate-pickup protection need review before scaling.
- **File lifecycle and backups:** download tokens expire, but production-grade automated deletion, backup, restore, and disaster recovery still need implementation and verification. Uploaded documents may contain private information; define access, retention, and deletion policies first.
- **Operational hardening:** add automated end-to-end tests, monitoring and alerts, HTTPS and WebSocket proxy support, secret rotation, rate-limit review, incident procedures, and production deployment checks.

Until these items are addressed, run the app in a controlled demo or internal test environment. Do not connect real payments or promise that a physical job has completed based only on a spooler acceptance status.

## 8. Production deployment checklist

When the missing product work is complete, a deployment should include at least:

- A public HTTPS web origin and HTTPS API origin; configure `PUBLIC_WEB_URL`, `CORS_ORIGIN`, `VITE_API_URL`, and `VITE_SOCKET_URL` to match them.
- WebSocket upgrade support in the reverse proxy for Socket.IO.
- MongoDB authentication, TLS, network restrictions, scheduled backups, and a tested restore procedure.
- A persistent, access-controlled `UPLOAD_DIR` with explicit retention and deletion behavior.
- Strong, unique `JWT_SECRET` and `PRINT_AGENT_SHARED_SECRET` values stored in a secret manager; do not use development defaults.
- A unique admin password and a process for staff account lifecycle and credential recovery.
- A Windows shop PC with tested drivers, sleep settings, print spooler, and a supervised Print Agent process that restarts after reboot.
- A separated production seed path so demo records and simulator devices are never created in the live shop database.
- A verified merchant payment integration and end-to-end physical print/collection tests before the QR is displayed to customers.

There is no Docker or production deployment configuration in this repository yet. Hosting providers, reverse proxy rules, service supervision, and backups must be configured for the chosen environment.
