
# Smart Campus Event Management System

## 1. Project Overview

The Smart Campus Event Management System is a full-stack web application that helps colleges manage student registrations for campus events and workshops.

The system manages:
- Campus events
- Student details
- Event registrations
- Confirmed registrations
- Waiting lists
- Registration cancellations
- Automatic waiting-list promotion
- Event reports
- Audit logs

## 2. Technologies Used

### Frontend
- HTML5
- CSS3
- Bootstrap 5
- JavaScript ES6+
- DOM Manipulation
- Fetch API

### Backend
- Node.js
- Express.js
- MongoDB
- Mongoose

## 3. Project Structure

```text
SmartCampusEventManagement/
│
├── index.html
├── css/
├── js/
│
├── backend/
│   ├── config/
│   │   └── db.js
│   │
│   ├── controllers/
│   │   ├── eventController.js
│   │   ├── registrationController.js
│   │   ├── auditController.js
│   │   ├── reportController.js
│   │   └── importController.js
│   │
│   ├── middleware/
│   │   └── errorMiddleware.js
│   │
│   ├── models/
│   │   ├── Event.js
│   │   ├── Student.js
│   │   ├── Registration.js
│   │   ├── AuditLog.js
│   │   └── IdempotencyKey.js
│   │
│   ├── routes/
│   │   ├── eventRoutes.js
│   │   ├── registrationRoutes.js
│   │   ├── auditRoutes.js
│   │   ├── reportRoutes.js
│   │   └── importRoutes.js
│   │
│   ├── scripts/
│   │   └── index-performance.js
│   ├── postman/
│   │   └── SmartCampusEventManagement.postman_collection.json
│   │
│   ├── .env.example
│   ├── .gitignore
│   ├── package.json
│   ├── seed.js
│   └── server.js
│
└── README.md
```

## 4. Installation and Setup

### Prerequisites

Install:
- Node.js
- npm
- MongoDB Atlas account or a MongoDB replica set (transactions require replica-set support; a plain standalone local MongoDB server is not sufficient)
- Visual Studio Code

### Step 1: Clone the repository

```bash
git clone YOUR_GITHUB_REPOSITORY_URL
```

### Step 2: Open the project

```bash
cd SmartCampusEventManagement
```

### Step 3: Install backend dependencies

```bash
cd backend
npm install
```

### Step 4: Configure environment variables

Copy `backend/.env.example` to `backend/.env` and add your own MongoDB connection string. The `.env` file must never be committed or included in the submission.

Example values:

```env
PORT=5000
MONGO_URI=your_mongodb_replica_set_connection_string
```

Use your own MongoDB connection string. Never commit `.env` or share its credentials.

### Step 5: Start the backend

Development mode:

```bash
npm run dev
```

Production mode:

```bash
npm start
```

The backend runs at:

http://localhost:5000

API base URL:

http://localhost:5000/api/v1

## 5. Database Collections

| Collection | Purpose |
|---|---|
| events | Stores event information and seat counts |
| students | Stores student information |
| registrations | Stores confirmed, waiting and cancelled registrations |
| auditlogs | Records database changes |
| idempotencykeys | Stores responses for safe request retries |

## 6. API Documentation

All API endpoints use:

`/api/v1`

### Events API

| Method | Endpoint | Description |
|---|---|---|
| GET | /events | Get all events |
| GET | /events/:id | Get one event |
| POST | /events | Create an event |
| PATCH | /events/:id | Update an event |
| DELETE | /events/:id | Soft-delete an event |

### Registrations API

| Method | Endpoint | Description |
|---|---|---|
| GET | /registrations | Get registrations |
| POST | /registrations | Register a student |
| PATCH | /registrations/:id/cancel | Cancel a registration |

### Reports API

| Method | Endpoint | Description |
|---|---|---|
| GET | /reports/events | Get event-wise reports |

### Audit Logs API

| Method | Endpoint | Description |
|---|---|---|
| GET | /auditlogs | Get audit logs |
| GET | /auditlogs?recordId=101 | Filter logs by record ID |
| GET | /auditlogs?collection=registrations | Filter logs by collection |
| GET | /auditlogs?action=CREATE | Filter logs by action |

### Migration API

| Method | Endpoint | Description |
|---|---|---|
| POST | /import | Import existing LocalStorage registration data |

The frontend checks for legacy Phase 1 data once, using these LocalStorage keys: `smartCampusRegistrations` (the Phase 1 project key), `registrations`, `eventRegistrations`, or `campusRegistrations`; optional event data may be stored under `campusEvents` or `events`. After a successful import (or when no legacy registrations exist), it writes `smartCampusPhase1MigrationCompleted=true` so the migration is not repeated. The migration endpoint accepts an optional `Idempotency-Key`. The migration requires registrations to contain student ID, student name, department, email and event ID. Event data is imported only when it also contains date, start time, end time and capacity. For the provided Phase 2 sample, run `npm run seed` before opening the frontend so the event schedule records exist in MongoDB.

### Postman collection

Import `backend/postman/SmartCampusEventManagement.postman_collection.json` into Postman. Set `baseUrl` to your API base URL. The collection includes example requests for event CRUD, registration, cancellation, reports, audit logs and migration. Update the sample IDs and idempotency keys when repeating create requests.

## 7. Important Business Rules

### No Double Booking

A student cannot be confirmed in two events whose schedules overlap.

### Event Capacity

The system uses atomic database updates to prevent multiple students from taking the same final seat.

### Waiting List

When an event is full, new registrations enter the waiting list with a position.

### Automatic Promotion

When a confirmed student cancels, the first eligible waiting student is promoted.

Students with a time clash are skipped without losing their waiting-list position.

### Idempotency

The optional `Idempotency-Key` header replays the original response when a POST request is retried with the same key. Use a new key for a new logical create/import request. Registration, event creation and migration persist the key and response in the `idempotencykeys` collection.

### Audit Trail

Event and registration create/update/delete/cancellation operations, plus student create/update operations performed during registration and migration, are recorded in the `auditlogs` collection.

### Soft Delete

Deleted events are marked with `isDeleted: true` instead of being permanently removed.

## 8. Database Indexes

The project uses:

1. Unique compound index on studentId and eventId for active registrations, with a partial filter on isActive.
2. Query index on eventId and status.

Query performance is analyzed using MongoDB:

```javascript
explain("executionStats")
```

The performance script can be run using:

```bash
npm run indexes
```

## 9. Seed Sample Data

To reset the database and insert the sample data:

```bash
npm run seed
```

**Warning:** This command deletes existing records from the project collections and replaces them with the sample data.

Do not run it when you need to preserve existing records.

## 10. API Response Format

Successful response:

```json
{
  "success": true,
  "data": {}
}
```

Error response:

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid request data"
  }
}
```

## 11. Testing

Important scenarios include:

- Event creation and updates
- Duplicate registration prevention
- Capacity enforcement
- Ten simultaneous registration requests for one available seat
- Waiting-list position management
- Cancellation and automatic promotion
- Time-clash prevention
- Idempotency key handling
- Audit-log generation
- Event report aggregation
- MongoDB index performance

## 12. Team Project

Project: Smart Campus Event Management System

Phase: Full-Stack Team Challenge – Phase 2

Backend: Node.js, Express.js and MongoDB

Frontend: HTML, CSS, Bootstrap and Vanilla JavaScript
