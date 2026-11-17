# DevFlow Command Center

Unified, self-hosted Multi-Account GitHub, Trello-style Drag-and-Drop Kanban, Cross-Project Gantt Timeline, and LAN Client Bug & Request Portal built for on-premise deployment on a **Dell PowerEdge R750** bare-metal server.

## Core Capabilities

1. **Multi-Account GitHub Manager**:
   - Store multiple Personal Access Tokens (PATs) across personal, agency, and client organization GitHub accounts.
   - Route each project's `owner/repo` to its designated GitHub account credential.
   - Outbound-only sync engine (no public IP or inbound firewall ports needed).

2. **Trello-Grade Drag & Drop Kanban (`@dnd-kit`)**:
   - Tactile column-to-column transitions and fractional card reordering (`Backlog` $\rightarrow$ `To Do` $\rightarrow$ `In Progress` $\rightarrow$ `Code Review / PR` $\rightarrow$ `Client QA` $\rightarrow$ `Done`).
   - Swimlane grouping: **Unified Board**, **Group by Project/Repo**, **Group by GitHub Account**, **Group by Client**, or **Group by Priority**.
   - Inline expandable subtask checklists and progress bars directly on cards.

3. **Built-in LAN Client Bug & Request Portal (`/portal`)**:
   - Replaces scattered WhatsApp chats and spreadsheets.
   - Each client receives a local network link (e.g., `http://<poweredge-lan-ip>:3000/portal?key=apex-lan-portal-2026`) to submit bugs and feature requests, attach screenshots, and view real-time engineering progress.
   - 1-click **"Promote to Kanban"** or **"Promote + Push GitHub Issue"** from the internal triage hub.

4. **Cross-Project Roadmap & Gantt Timeline**:
   - Interactive timeline visualizing milestones, start dates, and target due dates across all projects simultaneously.

---

## Running Locally (Development / Windows)

```bash
cd C:\Users\asus\.gemini\antigravity\scratch\devflow
npm run dev
```
Open `http://localhost:3000` (Command Center) or `http://localhost:3000/portal` (Client Portal).

---

## Deploying on Dell PowerEdge R750 (Bare-Metal Linux / Docker Compose)

1. Copy the project directory to `/opt/devflow` on your Dell PowerEdge R750 server.
2. Start the production stack (PostgreSQL 16 + Next.js Standalone bound to `0.0.0.0:3000`):
   ```bash
   docker compose up -d --build
   ```
3. *(Optional)* Enable automatic boot startup via systemd:
   ```bash
   sudo cp systemd/devflow.service /etc/systemd/system/
   sudo systemctl daemon-reload
   sudo systemctl enable --now devflow.service
   ```
4. *(Optional)* Schedule nightly PostgreSQL & attachment backups:
   ```bash
   chmod +x scripts/backup.sh
   ./scripts/backup.sh
   ```
