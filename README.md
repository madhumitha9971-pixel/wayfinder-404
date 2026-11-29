<div align="center">

# 🧭 WAYFINDER

### Find. Recover. Navigate.

**Automated broken-link recovery and edge-routing workbench**
powered by Wayback Machine intelligence, live HTTP probing, and confidence-gated redirect policies.

[![License: MIT](https://img.shields.io/badge/License-MIT-10b981.svg)](#-license)
[![Next.js](https://img.shields.io/badge/Next.js-15.5-000000.svg?logo=next.js)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178c6.svg?logo=typescript)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3.4-38bdf8.svg?logo=tailwindcss)](https://tailwindcss.com/)
[![Deployed on Vercel](https://img.shields.io/badge/Deployed_on-Vercel-000000.svg?logo=vercel)](https://wayfinder-404.vercel.app)

[**Live Demo**](https://wayfinder-404.vercel.app) · [**Features**](#-key-features) · [**Flowcharts**](#-how-it-works) · [**API**](#-api-reference) · [**Getting Started**](#-getting-started)

</div>

---

## 📑 Table of Contents

- [Overview](#-overview)
- [Why Wayfinder?](#-why-wayfinder)
- [How It Works](#-how-it-works)
- [Key Features](#-key-features)
- [Confidence-Gated Routing Policy](#-confidence-gated-routing-policy)
- [Walkthrough Scenarios](#-walkthrough-scenarios)
- [Architecture & Project Structure](#-architecture--project-structure)
- [API Reference](#-api-reference)
- [Getting Started](#-getting-started)
- [Tech Stack](#-tech-stack)
- [Contributing](#-contributing)
- [License](#-license)

---

## 🔎 Overview

**Wayfinder** repairs `404 Not Found` endpoints without introducing soft-404 SEO penalties. It combines:

- 🗄️ **Wayback Machine archive intelligence** to trace retired or migrated URLs
- 📡 **Live HTTP probing** to confirm the health of every candidate destination
- 🛡️ **Confidence-gated policies** (`301`, `302`, `410`) that only auto-redirect when the match is trustworthy

> **License:** Released under the [MIT License](#-license), free to use, modify, and deploy for personal and commercial projects.

---

## 💡 Why Wayfinder?

Traditional 404 handling falls into two traps:

| Trap | Consequence |
| :--- | :--- |
| **Leaving dead links unaddressed** | Breaks user journeys and wastes accumulated link equity. |
| **Redirecting every 404 to the homepage (`301 → /`)** | Search engines typically flag this as a **soft-404**, degrading crawl budget and rankings. |

Wayfinder solves both by scoring candidate destinations on **URL token similarity**, **directory structure**, **Wayback snapshot history**, and **live destination health** (`HTTP 200 OK`). Only candidates at or above the **70% safe threshold** are cleared for an automatic `301`. Everything else is blocked and routed to an **`HTTP 410 Gone`** edge rule.

---

## 🔄 How It Works

### End-to-End Recovery Flow

```mermaid
flowchart TD
    A([🔗 Broken URL or Route]) --> B[📡 Live HTTP Probe]
    B --> C{Response status?}
    C -->|"200 / healthy redirect"| D([✅ No repair needed])
    C -->|"404 hard-404"| E[🗄️ Wayback Machine Lookup]
    E --> F[🧭 Discover Candidate Routes]
    F --> G["📊 Score Candidates<br/>URL tokens · Content match<br/>Live status · Discovery source"]
    G --> H{"Best score ≥ 70%?"}
    H -->|Yes| I[🩺 Run 5-Step Safety Verification]
    H -->|No| L
    I --> J{"Destination healthy<br/>and loop-free?"}
    J -->|Yes| K[["✅ HTTP 301 Permanent Redirect"]]
    J -->|No| L[["🚫 HTTP 410 Gone<br/>Unsafe Repair Blocked"]]
    K --> M[⚙️ Generate Server Patch]
    L --> M
    M --> N([🧾 Verified Recovery Proof Card])

    style K fill:#10b981,color:#ffffff,stroke:#059669
    style L fill:#ef4444,color:#ffffff,stroke:#b91c1c
    style D fill:#3b82f6,color:#ffffff,stroke:#1d4ed8
    style N fill:#10b981,color:#ffffff,stroke:#059669
```

### 5-Step Safety Verification

```mermaid
flowchart LR
    S1["1️⃣ Check<br/>Destination<br/>HTTP 200 OK"] --> S2["2️⃣ Check<br/>Redirect Loop<br/>single hop"]
    S2 --> S3["3️⃣ Check<br/>Latency<br/>probe time in ms"]
    S3 --> S4["4️⃣ Recovery<br/>Configuration<br/>compile edge rules"]
    S4 --> S5["5️⃣ Test<br/>Repaired Link<br/>404 → 301 → 200"]
    S5 --> P(["🧾 Proof Card<br/>✓ Verified"])

    style P fill:#10b981,color:#ffffff,stroke:#059669
```

### Request Sequence

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant UI as SignalWorldLab (UI)
    participant API as /api/probe
    participant Web as Target Site
    participant WB as Wayback Machine

    User->>UI: Enter broken URL or pick a scenario
    UI->>API: GET /api/probe?target=...
    API->>Web: Probe target (status, latency)
    Web-->>API: 404 Not Found
    API->>WB: Query archive availability
    WB-->>API: Snapshot metadata
    API->>API: Discover and score candidate routes
    API-->>UI: Status, latency, classification, discoveredRoutes
    UI->>UI: Apply 70% threshold and run 5 safety checks
    UI-->>User: 3D evidence globe, proof card, server patches
```

---

## ✨ Key Features

### 1. 🗄️ Wayback Machine Archive Recovery
- Queries historical web captures to identify retired or migrated endpoints, such as legacy documentation moved to a new domain or path hierarchy.
- Compares archived page titles and structural metadata against live destination pages to verify semantic continuity before recommending a redirect.

### 2. 🛡️ Confidence-Gated Edge Policy (70% Safe Threshold)
- Visualizes every candidate score against a **70% Safe Threshold** meter with an itemized breakdown: `URL Tokens`, `Content Match`, `Live Status`, and `Discovery Source`.
- Automatically blocks unsafe fallback redirects below `70%` (**Unsafe Repair Blocked**) and recommends **`HTTP 410 Gone`** instead, while preserving an explicit manual override toggle for operators.

### 3. 🌐 Interactive 3D Recovery Evidence Globe
- Custom zero-dependency HTML5 Canvas 3D sphere (`SignalGlobe3D.tsx`) with drag-to-orbit rotation, zoom controls, and touch support.
- **Data-encoded geometry:** orbital distance reflects match confidence relative to a dashed **70% threshold ring**, and a glowing emerald arc highlights verified recovery routes.
- **Node Evidence Inspector:** click any node (`Target`, `Parent Folder`, `Match`, `Policy`, or `Archive History`) to view the underlying HTTP diagnostics and archive evidence.

### 4. ✅ Live 5-Step Safety Verification and Proof Card
- Runs five sequential checks on every scan: **Check Destination**, **Check Redirect Loop**, **Check Latency**, **Recovery Configuration**, and **Test Repaired Link**.
- Outputs a **Verified Recovery Proof Card** (`404 → 301 → 200 · 84 ms ✓ Verified`) with one-click **Copy** and **Share** actions.

### 5. 🚀 Deployable Multi-Platform Server Patches
Generates ready-to-deploy redirect and `410 Gone` rules for:

| Platform | Output |
| :--- | :--- |
| **Vercel** | `vercel.json` |
| **Next.js** | `next.config.ts` (`redirects()` / `rewrites()`) |
| **Nginx** | `nginx.conf` |
| **Apache** | `.htaccess` |

---

## 🚦 Confidence-Gated Routing Policy

```mermaid
flowchart LR
    X{{"Candidate<br/>confidence"}} -->|"≥ 70%"| G["✅ Verified Replacement<br/>HTTP 301 Permanent"]
    X -->|"20% – 69%"| Y["⚠️ Below Threshold<br/>HTTP 410 Gone<br/>manual override optional"]
    X -->|"< 20% or unhealthy"| R["🚫 No Suitable Replacement<br/>HTTP 410 Gone"]

    style G fill:#10b981,color:#ffffff,stroke:#059669
    style Y fill:#f59e0b,color:#111827,stroke:#d97706
    style R fill:#ef4444,color:#ffffff,stroke:#b91c1c
```

| Confidence Score | Classification | Recommended HTTP Policy | Automated Action | SEO Rationale |
| :--- | :--- | :--- | :--- | :--- |
| **≥ 70%** | **Verified Replacement** | `HTTP 301 Permanent` | Cleared and verified | High semantic and structural continuity preserves link equity. |
| **20% – 69%** | **Below 70% Threshold** | `HTTP 410 Gone` | Blocked (manual override optional) | Prevents soft-404 penalties from unrelated fallback redirects. |
| **< 20% or unhealthy** | **No Suitable Replacement** | `HTTP 410 Gone` | Blocked | Signals crawlers to cleanly de-index permanently removed URLs. |

---

## 🧪 Walkthrough Scenarios

Two built-in scenarios are available from the top command bar.

| | ✅ Archive Snapshot Recovery | 🛑 No-Match / 410 Safety Guard |
| :--- | :--- | :--- |
| **Confidence** | `89%` (default hero path) | `44%` |
| **Broken input** | `https://reactjs.org/docs/hooks-intro.html` | `/archive/missing-resource` |
| **Destination** | `https://react.dev/reference/react` | Best fallback: `/` |
| **Policy outcome** | `301` redirect cleared | Automatic redirect blocked, `410` emitted |
| **What you see** | Winning 3D globe arc lights up, all 5 safety checks pass, proof card `404 → 301 → 200 · 84 ms ✓ Verified` | Diagnostic actions (Wayback check, parent directory browser, `410` rule generator) and a `vercel.json` `410` rewrite rule |

---

## 🏗️ Architecture & Project Structure

```mermaid
flowchart TB
    subgraph Client["🖥️ Client (React)"]
        P["page.tsx"] --> W["SignalWorldLab.tsx<br/>workbench · threshold UI · verifier"]
        W --> G["SignalGlobe3D.tsx<br/>Canvas 3D evidence globe"]
    end

    subgraph Server["⚙️ Next.js API Routes"]
        PR["/api/probe<br/>probe · Wayback lookup · scorer"]
        RR["/api/redirects<br/>POST / DELETE rule manager"]
    end

    subgraph External["🌍 External"]
        T["Target URL"]
        WB["Wayback Machine API"]
    end

    W -->|"GET target"| PR
    W -->|"apply / revert rule"| RR
    PR --> T
    PR --> WB
```

```text
wayfinder-404/
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   ├── probe/
│   │   │   │   └── route.ts        # Live URL probe, Wayback lookup and candidate scorer
│   │   │   └── redirects/
│   │   │       └── route.ts        # Dynamic internal redirect rule manager (POST/DELETE)
│   │   ├── globals.css             # Dark telemetry theme and utility styles
│   │   ├── layout.tsx              # Root application layout and metadata
│   │   └── page.tsx                # Entry route rendering SignalWorldLab
│   └── components/
│       ├── SignalGlobe3D.tsx       # Interactive HTML5 Canvas 3D evidence globe
│       └── SignalWorldLab.tsx      # Core recovery workbench, threshold UI and verifier
├── package.json
├── tsconfig.json
└── README.md
```

---

## 📡 API Reference

### `GET /api/probe`

Probes a target URL or internal route, queries archive availability, and returns ranked recovery candidates.

| Parameter | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `target` | `string` | ✅ | Relative route (e.g. `/archive/missing-resource`) or full URL (e.g. `https://reactjs.org/docs/hooks-intro.html`) |

**Response `200 OK`** includes:
- HTTP status and response latency (`ms`)
- Page classification: `hard-404`, `healthy-redirect`, or `active-200`
- Wayback snapshot metadata
- Scored `discoveredRoutes`

**Example**

```bash
curl "http://localhost:3000/api/probe?target=/archive/missing-resource"
```

### `POST /api/redirects`

Applies an internal route redirect rule during live testing.

```json
{ "source": "/broken-path", "destination": "/recovered-path" }
```

### `DELETE /api/redirects`

Reverts a previously applied rule.

```bash
curl -X DELETE "http://localhost:3000/api/redirects?source=/broken-path"
```

---

## 🚀 Getting Started

### Prerequisites

- **Node.js** `18.18+` or `20+`
- **npm**, **pnpm**, or **yarn**

### Local Installation

```bash
# 1. Clone the repository
git clone https://github.com/madhumitha9971-pixel/wayfinder-404.git
cd wayfinder-404

# 2. Install dependencies
npm install

# 3. Start the development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) to launch the Wayfinder workbench.

### Production Build

```bash
npm run build
npm run start
```

### Deploy to Vercel

Import the repository in your Vercel dashboard. Next.js is detected automatically and **no environment variables are required**.

---

## 🧰 Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Framework** | [Next.js 15](https://nextjs.org/) (App Router) and [React](https://react.dev/) |
| **Language** | [TypeScript](https://www.typescriptlang.org/) |
| **Styling** | [Tailwind CSS](https://tailwindcss.com/) |
| **3D Visualization** | Custom HTML5 Canvas 2D/3D projection (`SignalGlobe3D`) |
| **Icons** | [Lucide React](https://lucide.dev/) |
| **Archive Intelligence** | Internet Archive Wayback Machine API |
| **Deployment** | [Vercel](https://vercel.com/) |

---

## 🤝 Contributing

Contributions, issues, and feature requests are welcome.

1. Fork the repository
2. Create a feature branch: `git checkout -b feature/your-feature`
3. Commit your changes: `git commit -m "feat: add your feature"`
4. Push to the branch: `git push origin feature/your-feature`
5. Open a Pull Request

---

## 📄 License

This project is licensed under the **MIT License**.

<details>
<summary>View full license text</summary>

```text
MIT License

Copyright (c) 2026 madhumitha9971-pixel

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

</details>

---

<div align="center">

**Built with care by [madhumitha9971-pixel](https://github.com/madhumitha9971-pixel)**

⭐ If Wayfinder helped you, consider starring the repo.

</div>
