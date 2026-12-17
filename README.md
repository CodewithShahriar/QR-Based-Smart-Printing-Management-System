# QR-Based Smart Printing Management System (MVP Demo)

A full-stack QR-based smart printing management system for photocopy and printing shops in Bangladesh.

## Architecture
- `apps/web`: React + TypeScript + Vite + Tailwind CSS + PDF.js + Socket.IO client
- `apps/api`: Node.js + Express + TypeScript + MongoDB (Mongoose) + Socket.IO + Multer + pdf-lib
- `apps/print-agent`: Python 3.10+ local Windows Print Spooler agent (supports `SIMULATION_MODE=true` when no physical printer is attached)
- `packages/shared`: Shared TypeScript types, pricing engine, page-range parser, and job state machine

## Windows Setup Instructions

### 1. Prerequisites
- **Node.js 20+** and **npm**
- **MongoDB Community Server** running locally on `mongodb://127.0.0.1:27017`
- **Python 3.10+** (for the local Print Agent)

### 2. Install Dependencies
```powershell
copy .env.example .env
npm install
npm run build --workspace=packages/shared
```

### 3. Run Backend & Frontend
In two separate PowerShell terminals:
```powershell
# Terminal 1: Backend API (http://localhost:4000)
npm run dev:api

# Terminal 2: Frontend Web (http://localhost:5173)
npm run dev:web
```
Default Admin credentials (auto-seeded on startup):
- **Email:** `admin@printshop.local`
- **Password:** `Admin@123456`

### 4. Run Python Print Agent
```powershell
cd apps\print-agent
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
python agent.py
```
By default, `SIMULATION_MODE=true` in `.env` so you can test the full workflow without a physical printer. Set `SIMULATION_MODE=false` on Windows 10/11 to discover and print to real Windows printers.

### 5. Testing from a Mobile Phone
1. Find your PC's local IPv4 address using `ipconfig` (e.g., `192.168.1.50`).
2. Set `PUBLIC_WEB_URL=http://192.168.1.50:5173` and `CORS_ORIGIN=http://192.168.1.50:5173,http://localhost:5173` in `.env`.
3. Open **Admin → Shop QR Code** and scan the QR code with your phone on the same Wi-Fi.
