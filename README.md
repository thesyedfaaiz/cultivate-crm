# Cultivate CRM

Multi-tenant MERN platform for Cultivate World — landscaping, hardscaping, construction, and inspection operations.

This repository is the **application codebase**. Product documents live one folder up.

## Structure

```
cultivate-crm/
  client/     React + Vite + TypeScript + Tailwind CSS
  server/     Node + Express + MongoDB + TypeScript (clean architecture)
```

## What this baseline includes

- Public signup that creates a **company (tenant)** + primary **location** + **Owner**
- Invite-only staff memberships
- Default system roles: Owner, Admin, Estimator, Project Manager, Site Supervisor, Field Staff, Finance, Designer, Design Manager
- Custom roles built from a canonical permission registry
- Permission scopes: organization / location / assigned / own
- Approval limits + approval queue foundation
- Audit log
- Storage and notification ports (local adapters today)
- Light / dark theme with reusable UI components

## Prerequisites

- Node.js 20+
- A MongoDB Atlas (or other) cluster connection string

## Setup

```bash
cd cultivate-crm

# Server env — paste your cluster URI into MONGODB_URI
cp server/.env.example server/.env

# Install
npm install --prefix server
npm install --prefix client
npm install

# Run both
npm run dev
```

- API: http://localhost:5000
- App: http://localhost:5173

Open `/signup` to create a company. That user becomes Owner; default roles and the primary location are seeded automatically.

## Architecture

Server modules follow clean architecture:

- `domain` — permission registry and shared rules
- `application` — use cases / services
- `infrastructure` — Mongo models, tokens, adapters
- `interface` — Express routes

Every tenant-owned record is scoped by `organizationId`. Location-aware records also carry `locationId`.

Client UI lives under `client/src/components/ui` and is theme-aware via a class-based dark mode.

## Next Phase 1 modules

After this baseline: leads/clients → price sheet → quotes/PDF → contracts → projects/stages → SMS/email → payments.



Person	Role	Email
Dana Test
Designer
dana.designer@test.cultivate.local
Morgan Test
Design Manager
morgan.design@test.cultivate.local
Pat Test
Project Manager
pat.manager@test.cultivate.local
Finn Test
Field Staff
finn.field@test.cultivate.local
Sam Test
Site Supervisor
sam.supervisor@test.cultivate.local