# EventHive API

Backend for an event and ticket booking platform. Organizers can create and manage events, and users can browse events, book tickets and cancel their bookings.

Built with Node.js, Express 5, TypeScript, PostgreSQL (`pg` driver, raw SQL), bcrypt and JWT.

## Links

- Live API: https://assignment-2-l2b8-ismailvercelapp.vercel.app
- Interview video: `<add video link here>`

## Setup

```bash
git clone <repo-url>
cd eventhive-api
npm install
```

Create a `.env` file in the root (see `.env.example`):

```
PORT=5000
DATABASE_URL=postgresql://user:password@host:5432/dbname?sslmode=require
JWT_SECRET=your_jwt_secret
JWT_EXPIRES_IN=7d
```

Run the project:

```bash
npm run dev      # development
npm run build    # compile typescript
npm start        # run compiled code
```

Tables (`users`, `events`, `bookings`) are created automatically when the server starts.

## Folder Structure

```
src/
├── app.ts
├── server.ts
├── config/        # env + database
├── middleware/    # auth and error handler
├── types/         # req.user type
├── utils/         # AppError, validation helpers
└── modules/
    ├── auth/
    ├── event/
    └── booking/
```

## Roles

- **attendee** – browse events, book tickets, see and cancel own bookings
- **organizer** – everything an attendee can do (except booking own events) + create, update, delete own events

## Authentication

Protected routes need a token in the `Authorization` header. Both formats work:

```
Authorization: Bearer <token>
Authorization: <token>
```

## API Endpoints

Base URL: `/api/v1`

| # | Method | Endpoint | Access |
|---|--------|----------|--------|
| 1 | POST | `/auth/signup` | Public |
| 2 | POST | `/auth/login` | Public |
| 3 | POST | `/events` | Organizer |
| 4 | GET | `/events` (`?search=`) | Public |
| 5 | GET | `/events/:id` | Public |
| 6 | PATCH | `/events/:id` | Organizer (owner) |
| 7 | DELETE | `/events/:id` | Organizer (owner) |
| 8 | POST | `/bookings` | Attendee / Organizer |
| 9 | GET | `/bookings` | Logged in user |
| 10 | PATCH | `/bookings/:id/cancel` | Booking owner |

### 1. Signup – `POST /auth/signup`

```json
{
  "name": "Sarah Connor",
  "email": "sarah@eventhive.com",
  "password": "securePassword123",
  "role": "organizer"
}
```

`role` is optional (default `attendee`). Returns `201`. Errors: `400`, `409` (email exists).

### 2. Login – `POST /auth/login`

```json
{
  "email": "sarah@eventhive.com",
  "password": "securePassword123"
}
```

Returns `200` with `token` and `user`. Errors: `400`, `401`.

### 3. Create Event – `POST /events`

```json
{
  "title": "TypeScript Advanced Architecture",
  "description": "Deep dive into enterprise TS patterns and modular design.",
  "category": "tech",
  "date": "2026-12-10T10:00:00.000Z",
  "location": "Dhaka Tech Hub",
  "total_seats": 50,
  "price": 1500.00
}
```

`available_seats` starts equal to `total_seats`. Returns `201`. Errors: `400`, `401`, `403`.

### 4. Get All Events – `GET /events`

Optional `search` query matches title or description (case insensitive). Newest events first. Returns `200`.

### 5. Get Single Event – `GET /events/:id`

Returns the event with an `organizer` object (`id`, `name`, `email`). Errors: `400`, `404`.

### 6. Update Event – `PATCH /events/:id`

Send any of `title`, `description`, `category`, `date`, `location`, `total_seats`, `price`.

If `total_seats` changes, `available_seats` becomes `total_seats - confirmed tickets sold`. If that is negative the request fails with `400`.

Errors: `400`, `401`, `403`, `404`.

### 7. Delete Event – `DELETE /events/:id`

Not allowed if the event has confirmed bookings (`400`). Errors: `401`, `403`, `404`.

### 8. Book Tickets – `POST /bookings`

```json
{
  "event_id": 1,
  "tickets_booked": 2
}
```

`total_price = price * tickets_booked`. Returns `201`.
Errors: `400` (validation, not enough seats, event already passed), `401`, `403` (own event), `404`.

### 9. My Bookings – `GET /bookings`

Returns the logged in user's bookings with event info, newest first.

### 10. Cancel Booking – `PATCH /bookings/:id/cancel`

Sets status to `cancelled` and gives the seats back to the event.
Errors: `400` (event already started), `401`, `403`, `404`, `409` (already cancelled).

## Response Format

Success:

```json
{
  "success": true,
  "message": "Operation description",
  "data": {}
}
```

Error:

```json
{
  "success": false,
  "message": "Validation Error",
  "errors": [{ "field": "tickets_booked", "message": "Must be at least 1" }]
}
```
