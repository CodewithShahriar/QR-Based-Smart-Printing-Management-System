# Smart QR-Based Printing Management System

> **Setup and real-world operations:** [Read the full installation, printer-agent, customer workflow, and production-readiness guide](docs/REAL-WORLD-SETUP.md).

<p align="center">
  <strong>Scan. Upload. Pay. Print.</strong>
  <br />
  A smarter way to print documents at photocopy and printing shops.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Status-MVP%20Development-blue?style=for-the-badge" alt="Project Status" />
  <img src="https://img.shields.io/badge/Platform-Web%20%2B%20Desktop-6366F1?style=for-the-badge" alt="Platform" />
  <img src="https://img.shields.io/badge/Payment-Demo%20Mode-orange?style=for-the-badge" alt="Payment Mode" />
  <img src="https://img.shields.io/badge/License-MIT-green?style=for-the-badge" alt="License" />
</p>

---

## 📌 Overview

**Smart QR-Based Printing Management System** is a QR-based printing management platform designed to simplify document printing at photocopy shops, educational institutions, offices, and commercial printing centers.

Traditionally, customers send PDF documents through WhatsApp, wait for shop staff to download the files, explain their printing preferences, and pay manually. This process can become slow and inefficient when multiple customers arrive simultaneously.

Smart QR-Based Printing Management System replaces this manual workflow with an automated digital experience.

Customers scan a QR code, upload their PDF, select printing options, view the calculated price, complete payment, and submit their print jobs. Shop owners manage the entire process through a centralized dashboard, including print queues, printer selection, transaction history, and revenue reports.

The system combines a modern web application with a local Print Agent that communicates with printers connected to the shop's computer.

> **Project Goal:** Build a reliable, secure, and scalable printing platform that makes document printing faster for customers and easier to manage for shop owners.

## App Preview

The screenshots below follow the customer journey in page order: QR start, PDF setup, payment, live print progress, and print completion.

<table width="100%">
  <tr>
    <td align="center" width="33%"><strong>1. QR Start</strong><br /><img src="docs/preview/1.png" width="190" alt="Customer QR start page" /></td>
    <td align="center" width="33%"><strong>2. PDF Upload and Print Options</strong><br /><img src="docs/preview/2.png" width="190" alt="PDF preview and print settings" /></td>
    <td align="center" width="33%"><strong>3. bKash-Themed Demo Checkout</strong><br /><img src="docs/preview/3.png" width="190" alt="Simulated bKash payment screen" /></td>
  </tr>
  <tr>
    <td colspan="3" align="center">
      <table align="center">
        <tr>
          <td align="center"><strong>4. Payment and Print Progress</strong><br /><img src="docs/preview/4.png" width="210" alt="Payment confirmation with live print progress" /></td>
          <td align="center"><strong>5. Print Complete and Pickup</strong><br /><img src="docs/preview/5.png" width="210" alt="Print completion and assigned printer pickup" /></td>
        </tr>
      </table>
    </td>
  </tr>
</table>

## ✨ Key Features

### 📱 Customer Experience

- **QR-Based Access** — Scan a shop's QR code to open its printing portal.
- **PDF Upload** — Upload documents directly from a smartphone or computer.
- **PDF Preview** — Review documents before submitting a print job.
- **Smart Page Counting** — Detect document page counts and validate selected page ranges.
- **Flexible Print Options** — Select page ranges, number of copies, color mode, and duplex printing.
- **Automatic Price Calculation** — Calculate printing costs based on configurable shop pricing.
- **Payment Simulation** — Test successful and failed payment scenarios without real transactions.
- **Order Tracking** — View order IDs and print job status.
- **Mobile-First Interface** — Designed for smartphones, tablets, and desktop computers.

### 🖥️ Shop Owner Dashboard

- Real-time printing dashboard.
- Pending, queued, printing, completed, and failed jobs.
- PDF preview and order details.
- Manual approval and print queue controls.
- Printer discovery and selection.
- Configurable printing rates.
- Daily, weekly, and monthly revenue reports.
- Transaction history and CSV exports.
- Print Agent connection monitoring.
- QR code generation and download.
- Job cancellation and controlled retry handling.

### 🖨️ Local Printing

- Dedicated Print Agent for the shop's computer.
- Windows printer discovery.
- Printer assignment for individual jobs.
- Secure document delivery.
- Print queue processing.
- Job status updates and error reporting.
- Simulation mode for development without a physical printer.
- Protection against accidental duplicate print submissions.

### 🔐 Security and Reliability

- Protected admin routes.
- Server-side price calculation.
- Server-side payment verification.
- PDF upload validation.
- Configurable file size limits.
- Authenticated Print Agent communication.
- Job state validation.
- Audit logs and transaction records.
- Secure document access and retention controls.

---

## 🏗️ System Architecture

Smart QR-Based Printing Management System uses a modular architecture that separates the customer-facing website, backend services, database, and local printing infrastructure.

```mermaid
flowchart TB
    C["Customer Smartphone"]
    A["Shop Admin Dashboard"]
    QR["Shop QR Code"]

    subgraph WEB["Web Application"]
        UI["React + TypeScript"]
        API["Express REST API"]
        WS["Socket.IO"]
    end

    subgraph CORE["Application Services"]
        PDF["PDF Upload & Processing"]
        PRICE["Pricing Engine"]
        PAY["Payment Service"]
        JOB["Print Job Manager"]
        QUEUE["Durable Job Queue"]
    end

    DB[("MongoDB")]
    STORE[("Protected PDF Storage")]

    subgraph LOCAL["Shop Computer"]
        AGENT["Python Print Agent"]
        SPOOL["Operating System Print Spooler"]
        PRINTER["Physical Printer"]
    end

    QR --> C
    C --> UI
    A --> UI
    UI <--> API
    UI <--> WS

    API --> PDF
    API --> PRICE
    API --> PAY
    API --> JOB

    PDF --> STORE
    JOB --> DB
    PAY --> DB
    JOB --> QUEUE

    QUEUE <--> AGENT
    AGENT --> SPOOL
    SPOOL --> PRINTER

    AGENT -. "Status and errors" .-> API
    WS -. "Live updates" .-> UI
```

### Architecture Components

| Component | Responsibility |
|---|---|
| Customer Website | QR access, PDF uploads, print options, pricing, and order tracking |
| Admin Dashboard | Job management, printer selection, settings, and reporting |
| Express API | Business logic, validation, authentication, and API endpoints |
| PDF Processing | PDF validation, metadata extraction, and page counting |
| Pricing Engine | Server-side calculation of print costs |
| Payment Service | Payment state management and gateway abstraction |
| Print Job Manager | Job lifecycle, assignment, and retry rules |
| MongoDB | Persistent application data |
| Protected File Storage | Uploaded PDFs and controlled document delivery |
| Print Agent | Connects the backend to printers on the shop's computer |
| Operating System Spooler | Submits jobs to the selected printer |
| Socket.IO | Live dashboard and job status updates |

**Important:** The Print Agent must never expose an unrestricted local control port to the public internet. It should use authenticated communication, and customer browsers must not directly control the shop's printer.

---

## 🔄 End-to-End Workflow

```mermaid
sequenceDiagram
    actor Customer
    participant Web as Customer Website
    participant API as Backend API
    participant DB as MongoDB
    participant Pay as Demo Payment Service
    participant Queue as Print Job Queue
    participant Agent as Local Print Agent
    participant Printer as Physical Printer
    participant Admin as Admin Dashboard

    Customer->>Web: Scan QR and upload PDF
    Web->>API: Submit PDF and print options
    API->>API: Validate PDF and calculate price
    API->>DB: Save order
    API-->>Web: Return order summary

    Customer->>Web: Select demo payment
    Web->>Pay: Initiate demo transaction
    Pay->>API: Process test payment
    API->>API: Verify payment server-side

    alt Payment successful
        API->>DB: Save verified demo payment
        API->>Queue: Add eligible print job
        Queue-->>Agent: Deliver authorized job
        Agent->>Printer: Submit print request
        Agent-->>API: Report submission status
        API-->>Admin: Publish job status update
        API-->>Web: Update customer order status
    else Payment failed
        API->>DB: Record failed payment attempt
        API-->>Web: Show payment failure
    end
```

### Job Lifecycle

```text
PDF Uploaded
     |
     v
Awaiting Payment
     |
     v
Payment Verified
     |
     v
Queued for Printing
     |
     v
Assigned to Printer
     |
     v
Printing / Sent to Printer
     |
     v
Completed or Awaiting Confirmation
```

Alternative outcomes include `failed` and `cancelled`.

A job must never be submitted to the printer unless its payment and authorization requirements have been satisfied. Retrying an uncertain job requires safeguards to avoid printing the same document twice.

---

## 🧰 Technology Stack

| Layer | Technology | Purpose |
|---|---|---|
| Frontend | React | Customer and admin interfaces |
| Language | TypeScript | Type safety |
| Build Tool | Vite | Development and production builds |
| Styling | Tailwind CSS | Responsive UI |
| Routing | React Router | Page navigation |
| Icons | Lucide React | Interface icons |
| PDF Viewer | PDF.js | PDF preview and rendering |
| Backend | Node.js + Express | REST API and application services |
| Database | MongoDB + Mongoose | Persistent data storage |
| Real-Time Updates | Socket.IO | Live job status |
| Print Agent | Python | Local printing integration |
| Printing | Windows Print Spooler | Windows printer submission |
| QR Code | QR generation library | Public shop printing URL |
| Validation | Zod or equivalent | Request and configuration validation |
| Testing | Vitest / suitable API test framework | Automated tests |

Dependencies and versions should be pinned and verified when the project is implemented.

---

## 📂 Project Structure

The recommended monorepo structure is:

```text
smart-qr-printing/
│
├── apps/
│   ├── web/
│   │   ├── public/
│   │   └── src/
│   │       ├── components/
│   │       ├── pages/
│   │       │   ├── customer/
│   │       │   └── admin/
│   │       ├── layouts/
│   │       ├── hooks/
│   │       ├── services/
│   │       ├── types/
│   │       └── main.tsx
│   │
│   └── api/
│       └── src/
│           ├── config/
│           ├── middleware/
│           ├── modules/
│           │   ├── auth/
│           │   ├── shops/
│           │   ├── uploads/
│           │   ├── pricing/
│           │   ├── payments/
│           │   ├── jobs/
│           │   ├── printers/
│           │   └── reports/
│           ├── services/
│           ├── sockets/
│           ├── utils/
│           └── server.ts
│
├── apps/
│   └── print-agent/
│       ├── agent/
│       │   ├── main.py
│       │   ├── api_client.py
│       │   ├── printer_manager.py
│       │   ├── job_processor.py
│       │   └── config.py
│       ├── requirements.txt
│       └── README.md
│
├── packages/
│   └── shared/
│       └── src/
│
├── docs/
│   ├── ARCHITECTURE.md
│   ├── API.md
│   ├── PRINT_AGENT.md
│   └── SECURITY.md
│
├── tests/
├── .env.example
├── .gitignore
├── package.json
├── package-lock.json
└── README.md
```

The exact structure may differ depending on the implementation. Keep the Print Agent separate from the web application and backend.

---

## 🗄️ Database Design

The following entities describe the recommended data model.

### 1. Shop

Stores shop identity, public printing URL, QR configuration, and pricing settings.

Example fields:

- `name`
- `slug`
- `publicUrl`
- `pricing`
- `defaultPrinterId`
- `createdAt`
- `updatedAt`

### 2. Admin User

Stores administrator authentication and permissions.

- `email`
- `passwordHash`
- `role`
- `shopId`
- `createdAt`

Passwords must be securely hashed, never stored as plaintext.

### 3. Print Job

Stores customer printing requests.

- `orderId`
- `shopId`
- `documentId`
- `selectedPages`
- `copies`
- `colorMode`
- `sidesMode`
- `calculatedPrice`
- `paymentStatus`
- `printStatus`
- `assignedPrinterId`
- `createdAt`
- `updatedAt`

### 4. Payment Transaction

Tracks demo payments and future gateway transactions.

- `transactionId`
- `orderId`
- `amount`
- `currency`
- `provider`
- `status`
- `verifiedAt`
- `createdAt`

Demo transactions must be explicitly labeled and must not be represented as real financial payments.

### 5. Printer / Device

Stores registered printing devices.

- `name`
- `shopId`
- `deviceId`
- `status`
- `lastSeenAt`
- `capabilities`

### 6. Print Event / Audit Log

Records meaningful state changes, job assignments, print submissions, failures, and administrative actions.

Sensitive document contents, passwords, and credentials must not be logged.

---

## 🔌 API Design

Recommended API routes:

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/health` | Check backend health |
| GET | `/api/shop/public/:slug` | Get public shop configuration |
| POST | `/api/uploads` | Upload a PDF |
| POST | `/api/pricing/quote` | Calculate printing price |
| POST | `/api/jobs` | Create a print job |
| GET | `/api/jobs/:id` | Get authorized job status |
| POST | `/api/payments/demo` | Initiate a demo payment |
| POST | `/api/payments/demo/:id/confirm` | Process a controlled demo result |
| POST | `/api/admin/login` | Authenticate an administrator |
| GET | `/api/admin/jobs` | List and filter jobs |
| PATCH | `/api/admin/jobs/:id` | Perform allowed job actions |
| GET | `/api/admin/printers` | List registered printers |
| PATCH | `/api/admin/printers/:id` | Update printer settings |
| GET | `/api/admin/reports` | Retrieve revenue and job reports |
| GET | `/api/agent/jobs/next` | Fetch an authorized eligible job |
| POST | `/api/agent/jobs/:id/events` | Report print events |

These routes are a proposed interface specification. Their availability depends on implementation.

All private routes must enforce authentication and authorization. Validate inputs on the server and apply appropriate rate limits.

---

## 💰 Pricing and Payment

Smart QR-Based Printing Management System uses configurable shop rates.

Example development defaults:

| Print Option | Example Rate |
|---|---:|
| Black & White | ৳2 per printed side |
| Color | ৳10 per printed side |
| Copies | Multiplies the selected output quantity |
| Custom Page Range | Charges only for selected pages |

These values are examples for development and should be configurable by the shop owner.

The backend must calculate the final amount based on validated page selections, copies, printing mode, and applicable printer capabilities.

### Demo Payment

The MVP includes a simulated payment flow for demonstration and testing.

- Successful demo payments can authorize eligible jobs.
- Failed demo payments must not authorize printing.
- Payment status must be verified on the server.
- Duplicate requests must not create duplicate transactions or jobs.

### Future Payment Integration

A production deployment may integrate a supported merchant payment gateway, such as an officially available bKash merchant integration or another suitable provider.

Real payment processing requires valid merchant credentials, server-side verification, and appropriate callback handling. The demo simulator does not process real money.

---

## 🖨️ Local Print Agent

The Print Agent connects the web-based platform to printers installed on the shop's computer.

### Responsibilities

1. Authenticate with the backend.
2. Discover available local printers.
3. Report device health.
4. Retrieve authorized print jobs.
5. Download validated PDF documents.
6. Submit documents to the selected printer.
7. Report submission results and errors.
8. Prevent automatic duplicate submissions.

### Windows Setup

A typical setup will involve:

1. Install Python using a supported version.
2. Create a virtual environment.
3. Install the dependencies listed in `requirements.txt`.
4. Configure the backend URL and device credentials.
5. Register the Print Agent with the backend.
6. Confirm that the expected printer is installed in Windows.
7. Run the agent in simulation mode.
8. Perform a controlled test print.

The exact commands and configuration depend on the implemented agent.

**Print status limitation:** Many ordinary printers do not reliably report whether every physical page was successfully produced. Distinguish between job acceptance, submission to the operating system, printer-reported completion, and verified physical output.

---

## 🚀 Getting Started

### Prerequisites

Install the following tools:

- Node.js LTS
- npm
- Python 3
- MongoDB local installation or an authorized MongoDB deployment
- Git
- A modern web browser

A physical printer is optional for simulation mode.

### 1. Clone the Repository

```bash
git clone <your-repository-url>
cd smart-qr-printing
```

Replace `<your-repository-url>` with the actual repository URL.

### 2. Install Dependencies

If the project is configured as an npm workspace:

```bash
npm install
```

Install Print Agent dependencies separately:

```bash
cd apps/print-agent
python -m venv .venv
```

On Windows Command Prompt:

```bat
.venv\Scripts\activate
pip install -r requirements.txt
```

Return to the project root after installation.

### 3. Configure Environment Variables

Create environment files based on the supplied `.env.example`.

Example backend configuration:

```env
NODE_ENV=development
PORT=5000

MONGODB_URI=mongodb://127.0.0.1:27017/smart_qr_printing

FRONTEND_URL=http://localhost:5173

UPLOAD_DIR=./uploads
MAX_UPLOAD_MB=20

PAYMENT_MODE=demo
PRINT_MODE=simulation
```

Use the actual variable names defined by the application. Never commit secrets or real credentials.

### 4. Start the Backend

```bash
npm run dev:api
```

The example API address is:

```text
http://localhost:5000
```

### 5. Start the Frontend

Open another terminal at the repository root:

```bash
npm run dev:web
```

The example frontend address is:

```text
http://localhost:5173
```

### 6. Start the Print Agent

Open a separate terminal, activate the Python virtual environment, and run the entry point implemented by the project.

For example:

```bash
python -m agent.main
```

The exact command depends on the package structure.

### 7. Open the Demo

Visit the frontend address, authenticate with the configured development administrator, and test the customer workflow.

Do not assume that these commands are available until the corresponding scripts and entry points have been implemented.

---

## 📲 Testing from a Mobile Phone

To demonstrate the customer experience on your own phone:

1. Connect the phone and development computer to the same trusted Wi-Fi network.
2. Configure the frontend development server to listen on the appropriate network interface.
3. Open the development computer's LAN address from the phone.
4. Generate a QR code containing that reachable address.
5. Upload a sample PDF and complete a demo payment.

For remote demonstrations, use an appropriately configured HTTPS tunnel or hosted deployment.

Do not expose MongoDB, the Print Agent's local control interface, or administrative credentials publicly.

---

## 🧪 Testing

The project should include automated tests for:

- PDF validation and upload limits
- Page range validation
- Price calculations
- Copies and duplex settings
- Demo payment success and failure
- Unauthorized admin requests
- Unpaid job rejection
- Job state transitions
- Duplicate payment prevention
- Duplicate print submission safeguards
- Printer offline and unavailable scenarios
- Report totals and transaction history

Run the test commands defined in the project's `package.json`.

The MVP should be tested in simulation mode before any physical printer is connected.

---

## 🔐 Security Considerations

Printing systems process potentially sensitive personal and academic documents.

Smart QR-Based Printing Management System should implement the following safeguards:

- Restrict admin access through authentication and authorization.
- Validate uploaded files and limit file size.
- Restrict document access to authorized users and services.
- Use authenticated Print Agent connections.
- Keep private keys and credentials outside source control.
- Verify payment status server-side.
- Prevent customers from modifying prices or print authorization.
- Apply upload and API rate limits.
- Avoid unrestricted shell execution.
- Keep audit records for sensitive administrative actions.
- Define a configurable retention period for uploaded documents.
- Delete expired documents securely where supported.
- Use HTTPS for production traffic.

A production deployment requires a security review before handling real customer documents or real payments.

---

## 📊 Roadmap

### Phase 1 — MVP Foundation
- [ ] Customer upload interface
- [ ] PDF preview and page selection
- [ ] Pricing engine
- [ ] Admin dashboard
- [ ] Database persistence
- [ ] Demo payment simulator

### Phase 2 — Printing Integration
- [ ] Python Print Agent
- [ ] Local printer discovery
- [ ] Printer assignment
- [ ] Real test printing
- [ ] Job status updates
- [ ] Duplicate submission safeguards

### Phase 3 — Shop Management
- [ ] QR code generation
- [ ] Revenue reports
- [ ] Transaction history
- [ ] CSV exports
- [ ] Configurable printing rates

### Phase 4 — Production Readiness
- [ ] Official merchant payment integration
- [ ] Production deployment
- [ ] HTTPS and monitoring
- [ ] Automated backups
- [ ] Document retention controls
- [ ] Security and load testing

### Phase 5 — Multi-Shop Platform
- [ ] Multiple shop accounts
- [ ] Shop-specific QR codes
- [ ] Isolated shop data
- [ ] Shop-specific printer management
- [ ] Subscription plans
- [ ] Platform-level administration

---

## 🎯 Project Vision

Smart QR-Based Printing Management System aims to make local printing more convenient by combining QR-based customer access, transparent pricing, digital payment workflows, and centralized printer management.

The long-term goal is to turn the MVP into a multi-shop platform that helps printing businesses reduce manual work, improve customer experience, and manage their operations more efficiently.

---

## 🤝 Contributing

Contributions, bug reports, feature suggestions, and improvements are welcome.

1. Fork the repository.
2. Create a feature branch.
3. Implement and test your changes.
4. Submit a pull request with a clear description.

Please avoid submitting secrets, real customer documents, or payment credentials.

## 📄 License

This project is intended to use the MIT License. Add the corresponding `LICENSE` file to the repository before distributing the software under that license.

---

## Project Status: Demo - Work in Progress

> **This project is not complete and is intended for demonstration and development. Some workflows use simulated data and behavior. Do not use it as a production printing or payment service.**

### Work Still Needed

- Integrate and verify an official merchant payment gateway; current payment behavior is simulated.
- Test the local Print Agent with real printers across supported shop computers and resolve device-specific issues.
- Finish production security, privacy, file-retention, backup, and recovery reviews.
- Configure and verify production hosting, HTTPS, monitoring, and operational support.
- Complete end-to-end testing for payment, printer failures, job retries, and customer notifications.

---

<p align="center">
  <strong>Smart QR-Based Printing Management System</strong>
  <br />
  Scan. Upload. Pay. Print.
  <br /><br />
  Built to make printing smarter. 🖨️
</p>
