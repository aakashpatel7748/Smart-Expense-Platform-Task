# SettleFlow — Smart Expense & Group Settlement Platform

A full-stack MERN application to track personal and group expenses, split bills using multiple sharing strategies, simplify pending debts automatically, and manage settlements.

## Core Features

- **Group Management**: Create, update, and delete expense groups (Trip, Home, Friends, Office) with currency support (`INR`, `USD`, `CAD`, `EUR`).
- **Member & Role Management**: Add/remove group members and manage `admin` vs `member` permissions.
- **Flexible Expense Splitting**:
  - **Equal Split**: Divides bills evenly with exact paisa/cent remainder distribution.
  - **Exact Amount Split**: Custom per-member amounts validated against total expense.
  - **Percentage Split**: Percentage-based allocation validated to 100%.
- **Automatic Balance & Debt Simplification**: Calculates per-member net balances (`Total Paid - Total Share + Settled`) and uses a greedy cash-flow algorithm to minimize the number of settlement transfers.
- **Pending & Completed Settlements**: Track pending payment requests, mark pending items as paid, or record direct settlements (UPI, Cash, Bank Transfer, Card).
- **Edit & Delete Consistency**: Updating or removing any expense or settlement immediately recalculates group balances and invalidates cached summaries.
- **Individual & Cross-Group Ledger**: Manage standalone personal expenses alongside group splits.
- **Dashboard Analytics**: Category breakdown and monthly spend trend charts powered by Recharts.
- **Search, Filter & Pagination**: Filter expenses by keyword, category, split method, group/personal scope, and sort order.
- **Redis Caching & MongoDB Indexing**: Caches group summaries and dashboard analytics with automatic prefix invalidation on mutations (gracefully falls back to MongoDB if Redis is offline).
- **JWT Authentication & Security**: Password hashing (`bcryptjs`), JWT bearer auth, `helmet`, CORS, and rate limiting.

## Tech Stack

- **Frontend**: React 18, Vite, Tailwind CSS, React Router, Axios, Recharts, Lucide Icons
- **Backend**: Node.js, Express, MongoDB, Mongoose, Redis (`ioredis`), JWT, Bcrypt
- **DevOps**: Docker & Docker Compose

## Project Structure

```
smart-expense-platform/
├── backend/
│   ├── src/
│   │   ├── config/        # MongoDB & Redis connections
│   │   ├── controllers/   # Route business logic
│   │   ├── middleware/    # Auth & error handling
│   │   ├── models/        # Mongoose schemas & indexes
│   │   ├── routes/        # Express API routes
│   │   ├── seeds/         # Demo data seeder
│   │   └── utils/         # Split & debt simplification math
│   ├── tests/             # Unit tests for split/balance logic
│   └── Dockerfile
├── frontend/
│   ├── src/
│   │   ├── api/           # Axios client & interceptors
│   │   ├── components/    # Modals & responsive layout
│   │   ├── context/       # Auth state context
│   │   ├── pages/         # Dashboard, Groups, GroupDetail, Expenses, Auth
│   │   └── utils/         # Currency, date & category helpers
│   ├── nginx.conf
│   └── Dockerfile
└── docker-compose.yml
```

## Local Setup & Execution

### Prerequisites
- Node.js 18+
- MongoDB running locally on `mongodb://127.0.0.1:27017` (or Atlas URI)
- Redis (optional — app gracefully runs in fallback mode if Redis is stopped)

### 1. Backend Setup
```bash
cd backend
cp .env.example .env
npm install
npm run seed    # Optional: populates demo user & sample groups
npm run dev     # Starts API on http://localhost:5000
```

### 2. Frontend Setup
```bash
cd frontend
npm install
npm run dev     # Starts React app on http://localhost:5173
```

### 3. Run Unit Tests
```bash
cd backend
npm test
```

### Demo Credentials (after `npm run seed`)
- **Email**: `aakash@example.com`
- **Password**: `Password@123`

## Running with Docker Compose

```bash
docker compose up --build
```
- Frontend: `http://localhost:3000`
- Backend API: `http://localhost:5000/api/health`

## API Endpoints Overview

- `POST /api/auth/register` | `POST /api/auth/login` | `GET /api/auth/me`
- `GET /api/groups` | `POST /api/groups` | `GET /api/groups/:id/summary` | `PUT /api/groups/:id` | `DELETE /api/groups/:id`
- `POST /api/groups/:id/members` | `PUT /api/groups/:id/members/:memberId` | `DELETE /api/groups/:id/members/:memberId`
- `GET /api/expenses` | `POST /api/expenses` | `PUT /api/expenses/:id` | `DELETE /api/expenses/:id`
- `GET /api/settlements` | `POST /api/settlements` | `PUT /api/settlements/:id` | `DELETE /api/settlements/:id`
- `GET /api/analytics/overview`
- `GET /api/health`

## Screenshots

### Dashboard Overview & Analytics
![Dashboard Overview](screenshots/01_dashboard_overview.png)

### Groups Management
![Groups List](screenshots/02_groups_list.png)

### Group Balances & Simplified Pending Settlements
![Group Balances](screenshots/03_group_balances.png)

### Expense Splitting (Equal, Exact & Percentage)
![Add Expense Split Modal](screenshots/04_add_expense_modal.png)

### Expenses Ledger (Search, Filter & Pagination)
![Expenses Ledger](screenshots/05_expenses_ledger.png)