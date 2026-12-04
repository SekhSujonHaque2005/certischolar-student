# CertiScholar Student Portal (`certischolar-student`)

[![Portal Role](https://img.shields.io/badge/Role-Enrolled_Student-ea580c?style=for-the-badge)](https://student.certischolar.company)
[![React 19](https://img.shields.io/badge/React-19-087ea4?style=for-the-badge&logo=react&logoColor=white)](https://react.dev/)
[![Governance](https://img.shields.io/badge/Spec-CS--SRS--002_v3.2-2563eb?style=for-the-badge)](https://github.com/SekhSujonHaque2005/certischolar-core/blob/main/BACKEND_ACCEPTANCE.md)
[![License: MIT](https://img.shields.io/badge/License-MIT-green?style=for-the-badge)](LICENSE)

`certischolar-student` is the role-scoped frontend portal for **Enrolled Students** in the CertiScholar platform. Students use it to complete institutional identity verification, submit scholarship applications with scheme-specific required documents, track real-time verification milestones, respond to document re-upload requests, manage renewals, and download their issued `ScholarPassport` (`CS-PASS-...`).

---

## Table of Contents

- [Why This Portal Exists](#why-this-portal-exists)
- [Workflow Diagram](#workflow-diagram)
- [Key Capabilities](#key-capabilities)
- [Technology Stack](#technology-stack)
- [Quick Start](#quick-start)
- [Environment Variables](#environment-variables)
- [End-User Manual](#end-user-manual)
- [Project Structure](#project-structure)
- [Verification and Contract Sync](#verification-and-contract-sync)
- [Contributing](#contributing)
- [License](#license)

---

## Why This Portal Exists

Scholarship applicants often abandon applications because they cannot tell which certificates are missing, whether an uploaded document was clear enough, or where an application sits in review. This portal guides students through gated identity onboarding first, validates required documents per scheme before final submission, and displays synchronized agent progress indicators for long-running OCR and evaluation operations.

---

## Workflow Diagram

```mermaid
flowchart TD
    SignIn["Authenticate via auth.certischolar.company"] --> Gate{"Identity Approved by Admin?"}
    Gate -->|Pending / Under Review| Onboarding["Onboarding Verification (Upload ID once; re-upload locked until Admin mail access)"]
    Onboarding -->|Admin Requests Re-upload| Onboarding
    Gate -->|Verified| Apply["4-Step Apply Wizard"]
    Apply --> Draft["1. Choose Open Scheme & Custom Steps"]
    Draft --> Upload["2. Upload Scheme Required Documents + Declarations"]
    Upload --> Submit["3. Submit Application (ETag + Evaluation Engine)"]
    Submit --> Track["4. Track Reviewer -> Committee Quorum -> ScholarPassport"]
```

---

## Key Capabilities

- **Verification Onboarding Gate (`OnboardingPage`, `VerificationGateModal`)**: Blocks scholarship application creation/submission until Admin approves student identity; locks repeated self-reuploads once `UNDER_REVIEW` unless Admin grants re-upload access via email.
- **4-Step Scholarship `ApplyWizard`**: Reads per-scheme `requiredDocuments`, `minDocumentsRequired`, and dynamic `customSteps` from Core, uploads files directly via `DropUploadField` with extension/size validation and progress telemetry, and submits under ETag concurrency (`If-Match`).
- **Real-Time Progress Feedback (`AgentProgress`)**: Displays step-by-step progress while document OCR, rule evaluation, and submission pipelines execute.
- **Application & Passport Center (`ApplicationTrack`, `EligibilityCheck`)**: Tracks status (`DRAFT`, `SUBMITTED`, `UNDER_REVIEW`, `NEEDS_REUPLOAD`, `COMMITTEE_REVIEW`, `FINAL_AWARDED`), committee chat messages, renewals, inbox notifications, and verifiable `ScholarPassport` records.

---

## Technology Stack

| Layer | Technology |
| :--- | :--- |
| Framework | React 19, Vite, Bun |
| UI Primitives & Charts | Radix UI (`dialog`, `dropdown-menu`, `progress`, `switch`, `tabs`, `tooltip`), Recharts, Lucide React |
| Document Preview & Motion | `pdfjs-dist`, Framer Motion, Tailwind CSS v4 |
| Code Quality | Oxlint (`oxlint`), shared OpenAPI schema contract (`src/workspace/config.json`) |

---

## Quick Start

### Prerequisites
- [Bun](https://bun.sh/) (`>= 1.1`)
- Running `certischolar-core` (`http://127.0.0.1:8000`) and `certischolar-auth` (`http://127.0.0.1:8080`)

### Run Locally
```bash
cp .env.example .env
bun install
bun run dev
```
Open `http://localhost:3001`. The Vite dev server proxies `/api/v1/` to `http://127.0.0.1:8000` (set `CERTISCHOLAR_CORE_DEV_ORIGIN` to override).

---

## Environment Variables

| Variable | Description |
| :--- | :--- |
| `VITE_AUTH_PORTAL_URL` | HTTPS Auth gateway origin (for example `https://auth.certischolar.company`) |
| `VITE_CORE_API_URL` | HTTPS Core REST API origin (`https://...`) when not reverse-proxied on same origin |
| `CERTISCHOLAR_CORE_DEV_ORIGIN` | Optional local Core API target used by `vite.config.js` dev proxy |

Browser sessions exchange their Auth HTTP-only gateway cookie for an in-memory role-bound portal assertion (`Authorization: Bearer ...`). Register the portal origin with both Auth and Core CORS allowlists.

---

## End-User Manual

1. Sign in at `auth.certischolar.company/login` using your student registration number or university email (or University SSO).
2. Open **Verification** (`#/onboarding`), select your institutional ID type, fill legal/academic profile metadata, and upload a readable PDF/PNG/JPEG/WebP document (`max 5 MiB`). Wait for Admin approval (re-upload unlocks automatically if Admin sends a re-upload request email).
3. Open **Apply** (`#/apply`) once verified, pick an open scheme, complete declarations and extra questions, upload every required document (`MARKSHEET_12TH`, `INCOME_CERTIFICATE`, `CASTE_CERTIFICATE`, etc.), and click **Submit Application**.
4. Monitor **Applications** (`#/applications`) for reviewer remarks or re-upload requests, **Passport** (`#/passport`) once awarded, and **Notifications** (`#/inbox`) for updates.

---

## Project Structure

```text
certischolar-student/
├── public/                 # Brand favicon and static assets
├── src/
│   ├── workspace/
│   │   ├── ApplyWizard.jsx         # 4-step application + document upload flow
│   │   ├── ApplicationTrack.jsx    # End-to-end milestone timeline
│   │   ├── EligibilityCheck.jsx    # Criteria comparison helper
│   │   ├── Overview.jsx            # Dashboard KPIs and pending actions
│   │   ├── Resources.jsx           # Schema-driven resource inspector/actions
│   │   ├── config.json             # Role-filtered OpenAPI operations and sections
│   │   └── ui/                     # AgentProgress, DropUploadField, OnboardingPage, RadixUI
├── .env.example            # Runtime origin configuration template
├── package.json            # dev (--port 3001), build, lint, preview
└── vite.config.js          # Vite + /api/v1 proxy config
```

---

## Verification and Contract Sync

```bash
bun run lint
bun run build
```

When the backend OpenAPI specification changes in [certischolar-api.yaml](https://github.com/SekhSujonHaque2005/certischolar-core/blob/main/contracts/openapi/v1/certischolar-api.yaml), regenerate the checked-in contract and shared workspace primitives from the master root workspace:

```bash
python scripts/portals/sync.py
bun test scripts/portals/tests
```

---

## Contributing

1. Ensure every new `call('<operationId>', ...)` call matches a valid key in `src/workspace/config.json`.
2. Preserve all accessibility guards (`AriaListbox`, `VerificationGateCard`, contrast rules, keyboard navigation).
3. Run `bun run lint` and `bun run build` with zero warnings before submitting changes.

---

## License

Released under the [MIT License](LICENSE). See the root [CertiScholar Workspace README](https://github.com/SekhSujonHaque2005/workspace-CertiScholar-) for sibling services.
