
      import { createRequire } from 'module';
      const require = createRequire(import.meta.url);
    

// src/app.ts
import express from "express";

// src/modules/auth/auth.route.ts
import { Router } from "express";

// src/modules/auth/auth.service.ts
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";

// src/config/db.ts
import { Pool } from "pg";

// src/config/env.ts
import dotenv from "dotenv";
import path from "path";
dotenv.config({ path: path.join(process.cwd(), ".env") });
var config = {
  port: process.env.PORT || 5e3,
  database_url: process.env.DATABASE_URL,
  jwt_secret: process.env.JWT_SECRET,
  jwt_expires_in: process.env.JWT_EXPIRES_IN || "7d"
};
var env_default = config;

// src/config/db.ts
var pool = new Pool({
  connectionString: env_default.database_url
});
var initDB = async () => {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      name VARCHAR(100) NOT NULL,
      email VARCHAR(150) UNIQUE NOT NULL,
      password TEXT NOT NULL,
      role VARCHAR(20) NOT NULL DEFAULT 'attendee' CHECK (role IN ('attendee', 'organizer')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS events (
      id SERIAL PRIMARY KEY,
      title VARCHAR(200) NOT NULL,
      description TEXT NOT NULL,
      category VARCHAR(50) NOT NULL,
      date TIMESTAMPTZ NOT NULL,
      location VARCHAR(255) NOT NULL,
      total_seats INT NOT NULL CHECK (total_seats > 0),
      available_seats INT NOT NULL CHECK (available_seats >= 0 AND available_seats <= total_seats),
      price NUMERIC(10, 2) NOT NULL CHECK (price >= 0),
      organizer_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS bookings (
      id SERIAL PRIMARY KEY,
      event_id INT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      attendee_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      tickets_booked INT NOT NULL CHECK (tickets_booked > 0),
      total_price NUMERIC(10, 2) NOT NULL CHECK (total_price >= 0),
      status VARCHAR(20) NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'cancelled')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  console.log("Database tables ready");
};

// src/utils/AppError.ts
var AppError = class extends Error {
  statusCode;
  errors;
  constructor(statusCode, message, errors) {
    super(message);
    this.statusCode = statusCode;
    this.errors = errors;
  }
};
var AppError_default = AppError;

// src/utils/validation.ts
var isNonEmptyString = (value) => {
  return typeof value === "string" && value.trim().length > 0;
};
var isPositiveInt = (value) => {
  return typeof value === "number" && Number.isInteger(value) && value > 0;
};
var isValidDate = (value) => {
  return typeof value === "string" && !isNaN(new Date(value).getTime());
};
var parseId = (value) => {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) {
    throw new AppError_default(400, "Invalid id");
  }
  return id;
};

// src/modules/auth/auth.service.ts
var emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
var signup = async (payload) => {
  const { name, email, password, role } = payload || {};
  const errors = [];
  if (!isNonEmptyString(name)) {
    errors.push({ field: "name", message: "Name is required" });
  }
  if (typeof email !== "string" || !emailRegex.test(email)) {
    errors.push({ field: "email", message: "Valid email is required" });
  }
  if (typeof password !== "string" || password.length < 6) {
    errors.push({ field: "password", message: "Password must be at least 6 characters" });
  }
  if (role !== void 0 && role !== "attendee" && role !== "organizer") {
    errors.push({ field: "role", message: "Role must be attendee or organizer" });
  }
  if (errors.length) {
    throw new AppError_default(400, "Validation Error", errors);
  }
  const existing = await pool.query("SELECT id FROM users WHERE email = $1", [email]);
  if (existing.rows.length > 0) {
    throw new AppError_default(409, "Email already registered");
  }
  const hashedPassword = await bcrypt.hash(password, 10);
  const result = await pool.query(
    `INSERT INTO users (name, email, password, role)
     VALUES ($1, $2, $3, $4)
     RETURNING id, name, email, role, created_at, updated_at`,
    [name, email, hashedPassword, role || "attendee"]
  );
  return result.rows[0];
};
var login = async (payload) => {
  const { email, password } = payload || {};
  const errors = [];
  if (!isNonEmptyString(email)) {
    errors.push({ field: "email", message: "Email is required" });
  }
  if (!isNonEmptyString(password)) {
    errors.push({ field: "password", message: "Password is required" });
  }
  if (errors.length) {
    throw new AppError_default(400, "Validation Error", errors);
  }
  const result = await pool.query("SELECT * FROM users WHERE email = $1", [email]);
  const user = result.rows[0];
  if (!user) {
    throw new AppError_default(401, "Invalid email or password");
  }
  const isMatched = await bcrypt.compare(password, user.password);
  if (!isMatched) {
    throw new AppError_default(401, "Invalid email or password");
  }
  const token = jwt.sign({ id: user.id, role: user.role }, env_default.jwt_secret, {
    expiresIn: env_default.jwt_expires_in
  });
  return {
    token,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role
    }
  };
};
var authService = {
  signup,
  login
};

// src/modules/auth/auth.controller.ts
var signup2 = async (req, res) => {
  const result = await authService.signup(req.body);
  res.status(201).json({
    success: true,
    message: "User registered successfully",
    data: result
  });
};
var login2 = async (req, res) => {
  const result = await authService.login(req.body);
  res.status(200).json({
    success: true,
    message: "Login successful",
    data: result
  });
};
var authController = {
  signup: signup2,
  login: login2
};

// src/modules/auth/auth.route.ts
var router = Router();
router.post("/signup", authController.signup);
router.post("/login", authController.login);
var authRoutes = router;

// src/modules/event/event.route.ts
import { Router as Router2 } from "express";

// src/middleware/auth.middleware.ts
import jwt2 from "jsonwebtoken";
var auth = (...roles) => {
  return (req, res, next) => {
    const authHeader = req.headers.authorization;
    if (!authHeader) {
      throw new AppError_default(401, "Unauthorized access");
    }
    const token = authHeader.startsWith("Bearer ") ? authHeader.split(" ")[1] : authHeader;
    if (!token) {
      throw new AppError_default(401, "Unauthorized access");
    }
    let decoded;
    try {
      decoded = jwt2.verify(token, env_default.jwt_secret);
    } catch (err) {
      throw new AppError_default(401, "Invalid or expired token");
    }
    req.user = { id: decoded.id, role: decoded.role };
    if (roles.length && !roles.includes(decoded.role)) {
      throw new AppError_default(403, "Forbidden access");
    }
    next();
  };
};
var auth_middleware_default = auth;

// src/modules/event/event.service.ts
var updatableFields = [
  "title",
  "description",
  "category",
  "date",
  "location",
  "total_seats",
  "price"
];
var validateEventFields = (payload, isUpdate) => {
  const errors = [];
  for (const field of ["title", "description", "category", "location"]) {
    if (isUpdate && payload[field] === void 0) continue;
    if (!isNonEmptyString(payload[field])) {
      errors.push({ field, message: `${field} is required` });
    }
  }
  if (!(isUpdate && payload.date === void 0) && !isValidDate(payload.date)) {
    errors.push({ field: "date", message: "date must be a valid date" });
  }
  if (!(isUpdate && payload.total_seats === void 0) && !isPositiveInt(payload.total_seats)) {
    errors.push({ field: "total_seats", message: "total_seats must be a number greater than 0" });
  }
  if (!(isUpdate && payload.price === void 0) && (typeof payload.price !== "number" || payload.price < 0)) {
    errors.push({ field: "price", message: "price must be 0 or greater" });
  }
  if (errors.length) {
    throw new AppError_default(400, "Validation Error", errors);
  }
};
var createEvent = async (payload, organizerId) => {
  validateEventFields(payload || {}, false);
  const { title, description, category, date, location, total_seats, price } = payload;
  const result = await pool.query(
    `INSERT INTO events (title, description, category, date, location, total_seats, available_seats, price, organizer_id)
     VALUES ($1, $2, $3, $4, $5, $6, $6, $7, $8)
     RETURNING *`,
    [title, description, category, date, location, total_seats, price, organizerId]
  );
  return result.rows[0];
};
var getAllEvents = async (search) => {
  if (search) {
    const result2 = await pool.query(
      `SELECT * FROM events
       WHERE title ILIKE $1 OR description ILIKE $1
       ORDER BY created_at DESC`,
      [`%${search}%`]
    );
    return result2.rows;
  }
  const result = await pool.query("SELECT * FROM events ORDER BY created_at DESC");
  return result.rows;
};
var getSingleEvent = async (id) => {
  const result = await pool.query("SELECT * FROM events WHERE id = $1", [id]);
  const event = result.rows[0];
  if (!event) {
    throw new AppError_default(404, "Event not found");
  }
  const userResult = await pool.query(
    "SELECT id, name, email FROM users WHERE id = $1",
    [event.organizer_id]
  );
  const { created_at, updated_at, ...rest } = event;
  return {
    ...rest,
    organizer: userResult.rows[0],
    created_at,
    updated_at
  };
};
var updateEvent = async (id, payload, userId) => {
  const eventResult = await pool.query("SELECT * FROM events WHERE id = $1", [id]);
  const event = eventResult.rows[0];
  if (!event) {
    throw new AppError_default(404, "Event not found");
  }
  if (event.organizer_id !== userId) {
    throw new AppError_default(403, "You can only update your own events");
  }
  const data = payload || {};
  const fields = updatableFields.filter((field) => data[field] !== void 0);
  if (fields.length === 0) {
    throw new AppError_default(400, "At least one field is required to update");
  }
  validateEventFields(data, true);
  const setParts = [];
  const values = [];
  fields.forEach((field) => {
    values.push(data[field]);
    setParts.push(`${field} = $${values.length}`);
  });
  if (data.total_seats !== void 0) {
    const soldResult = await pool.query(
      `SELECT COALESCE(SUM(tickets_booked), 0)::int AS sold
       FROM bookings WHERE event_id = $1 AND status = 'confirmed'`,
      [id]
    );
    const sold = soldResult.rows[0].sold;
    const newAvailable = data.total_seats - sold;
    if (newAvailable < 0) {
      throw new AppError_default(400, "total_seats cannot be lower than tickets already sold");
    }
    values.push(newAvailable);
    setParts.push(`available_seats = $${values.length}`);
  }
  values.push(id);
  const result = await pool.query(
    `UPDATE events SET ${setParts.join(", ")}, updated_at = NOW()
     WHERE id = $${values.length}
     RETURNING *`,
    values
  );
  return result.rows[0];
};
var deleteEvent = async (id, userId) => {
  const eventResult = await pool.query("SELECT * FROM events WHERE id = $1", [id]);
  const event = eventResult.rows[0];
  if (!event) {
    throw new AppError_default(404, "Event not found");
  }
  if (event.organizer_id !== userId) {
    throw new AppError_default(403, "You can only delete your own events");
  }
  const bookingResult = await pool.query(
    "SELECT id FROM bookings WHERE event_id = $1 AND status = 'confirmed' LIMIT 1",
    [id]
  );
  if (bookingResult.rows.length > 0) {
    throw new AppError_default(400, "Cannot delete event with confirmed bookings");
  }
  await pool.query("DELETE FROM events WHERE id = $1", [id]);
};
var eventService = {
  createEvent,
  getAllEvents,
  getSingleEvent,
  updateEvent,
  deleteEvent
};

// src/modules/event/event.controller.ts
var createEvent2 = async (req, res) => {
  const result = await eventService.createEvent(req.body, req.user.id);
  res.status(201).json({
    success: true,
    message: "Event created successfully",
    data: result
  });
};
var getAllEvents2 = async (req, res) => {
  const search = typeof req.query.search === "string" ? req.query.search : void 0;
  const result = await eventService.getAllEvents(search);
  res.status(200).json({
    success: true,
    message: "Events retrieved successfully",
    data: result
  });
};
var getSingleEvent2 = async (req, res) => {
  const id = parseId(req.params.id);
  const result = await eventService.getSingleEvent(id);
  res.status(200).json({
    success: true,
    message: "Event retrieved successfully",
    data: result
  });
};
var updateEvent2 = async (req, res) => {
  const id = parseId(req.params.id);
  const result = await eventService.updateEvent(id, req.body, req.user.id);
  res.status(200).json({
    success: true,
    message: "Event updated successfully",
    data: result
  });
};
var deleteEvent2 = async (req, res) => {
  const id = parseId(req.params.id);
  await eventService.deleteEvent(id, req.user.id);
  res.status(200).json({
    success: true,
    message: "Event deleted successfully",
    data: null
  });
};
var eventController = {
  createEvent: createEvent2,
  getAllEvents: getAllEvents2,
  getSingleEvent: getSingleEvent2,
  updateEvent: updateEvent2,
  deleteEvent: deleteEvent2
};

// src/modules/event/event.route.ts
var router2 = Router2();
router2.post("/", auth_middleware_default("organizer"), eventController.createEvent);
router2.get("/", eventController.getAllEvents);
router2.get("/:id", eventController.getSingleEvent);
router2.patch("/:id", auth_middleware_default("organizer"), eventController.updateEvent);
router2.delete("/:id", auth_middleware_default("organizer"), eventController.deleteEvent);
var eventRoutes = router2;

// src/modules/booking/booking.route.ts
import { Router as Router3 } from "express";

// src/modules/booking/booking.service.ts
var createBooking = async (payload, userId) => {
  const { event_id, tickets_booked } = payload || {};
  const errors = [];
  if (!isPositiveInt(event_id)) {
    errors.push({ field: "event_id", message: "event_id must be a valid id" });
  }
  if (!isPositiveInt(tickets_booked)) {
    errors.push({ field: "tickets_booked", message: "Must be at least 1" });
  }
  if (errors.length) {
    throw new AppError_default(400, "Validation Error", errors);
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const eventResult = await client.query(
      "SELECT * FROM events WHERE id = $1 FOR UPDATE",
      [event_id]
    );
    const event = eventResult.rows[0];
    if (!event) {
      throw new AppError_default(404, "Event not found");
    }
    if (event.organizer_id === userId) {
      throw new AppError_default(403, "You cannot book tickets for your own event");
    }
    if (new Date(event.date) <= /* @__PURE__ */ new Date()) {
      throw new AppError_default(400, "This event has already passed");
    }
    if (event.available_seats < tickets_booked) {
      throw new AppError_default(400, "Insufficient available seats for this event");
    }
    const totalPrice = (Number(event.price) * tickets_booked).toFixed(2);
    await client.query(
      `UPDATE events SET available_seats = available_seats - $1, updated_at = NOW()
       WHERE id = $2`,
      [tickets_booked, event_id]
    );
    const bookingResult = await client.query(
      `INSERT INTO bookings (event_id, attendee_id, tickets_booked, total_price)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [event_id, userId, tickets_booked, totalPrice]
    );
    await client.query("COMMIT");
    return bookingResult.rows[0];
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
};
var getMyBookings = async (userId) => {
  const result = await pool.query(
    `SELECT b.id, b.tickets_booked, b.total_price, b.status, b.created_at,
            e.id AS event_id, e.title, e.date, e.location
     FROM bookings b
     JOIN events e ON b.event_id = e.id
     WHERE b.attendee_id = $1
     ORDER BY b.created_at DESC`,
    [userId]
  );
  return result.rows.map((row) => ({
    id: row.id,
    event: {
      id: row.event_id,
      title: row.title,
      date: row.date,
      location: row.location
    },
    tickets_booked: row.tickets_booked,
    total_price: row.total_price,
    status: row.status,
    created_at: row.created_at
  }));
};
var cancelBooking = async (id, userId) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const bookingResult = await client.query(
      "SELECT * FROM bookings WHERE id = $1 FOR UPDATE",
      [id]
    );
    const booking = bookingResult.rows[0];
    if (!booking) {
      throw new AppError_default(404, "Booking not found");
    }
    if (booking.attendee_id !== userId) {
      throw new AppError_default(403, "You can only cancel your own bookings");
    }
    if (booking.status === "cancelled") {
      throw new AppError_default(409, "Booking is already cancelled");
    }
    const eventResult = await client.query(
      "SELECT * FROM events WHERE id = $1 FOR UPDATE",
      [booking.event_id]
    );
    const event = eventResult.rows[0];
    if (new Date(event.date) <= /* @__PURE__ */ new Date()) {
      throw new AppError_default(400, "Cannot cancel booking after the event has started");
    }
    const updated = await client.query(
      `UPDATE bookings SET status = 'cancelled', updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [id]
    );
    await client.query(
      `UPDATE events SET available_seats = available_seats + $1, updated_at = NOW()
       WHERE id = $2`,
      [booking.tickets_booked, booking.event_id]
    );
    await client.query("COMMIT");
    return updated.rows[0];
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
};
var bookingService = {
  createBooking,
  getMyBookings,
  cancelBooking
};

// src/modules/booking/booking.controller.ts
var createBooking2 = async (req, res) => {
  const result = await bookingService.createBooking(req.body, req.user.id);
  res.status(201).json({
    success: true,
    message: "Tickets booked successfully",
    data: result
  });
};
var getMyBookings2 = async (req, res) => {
  const result = await bookingService.getMyBookings(req.user.id);
  res.status(200).json({
    success: true,
    message: "Bookings retrieved successfully",
    data: result
  });
};
var cancelBooking2 = async (req, res) => {
  const id = parseId(req.params.id);
  const result = await bookingService.cancelBooking(id, req.user.id);
  res.status(200).json({
    success: true,
    message: "Booking cancelled successfully",
    data: result
  });
};
var bookingController = {
  createBooking: createBooking2,
  getMyBookings: getMyBookings2,
  cancelBooking: cancelBooking2
};

// src/modules/booking/booking.route.ts
var router3 = Router3();
router3.post("/", auth_middleware_default("attendee", "organizer"), bookingController.createBooking);
router3.get("/", auth_middleware_default(), bookingController.getMyBookings);
router3.patch("/:id/cancel", auth_middleware_default(), bookingController.cancelBooking);
var bookingRoutes = router3;

// src/middleware/error.middleware.ts
var errorHandler = (err, req, res, next) => {
  if (err instanceof AppError_default) {
    const body = { success: false, message: err.message };
    if (err.errors) {
      body.errors = err.errors;
    }
    res.status(err.statusCode).json(body);
    return;
  }
  if (err.type === "entity.parse.failed") {
    res.status(400).json({ success: false, message: "Invalid JSON body" });
    return;
  }
  if (err.code === "23505") {
    res.status(409).json({ success: false, message: "Duplicate value" });
    return;
  }
  console.log(err);
  res.status(500).json({ success: false, message: "Something went wrong" });
};
var error_middleware_default = errorHandler;

// src/app.ts
var app = express();
app.use(express.json());
app.get("/", (req, res) => {
  res.send("EventHive server is running");
});
app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/events", eventRoutes);
app.use("/api/v1/bookings", bookingRoutes);
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "Route not found"
  });
});
app.use(error_middleware_default);
var app_default = app;

// src/server.ts
var main = async () => {
  try {
    await initDB();
    app_default.listen(env_default.port, () => {
      console.log(`Server is running on port ${env_default.port}`);
    });
  } catch (err) {
    console.log("Failed to start server", err);
    process.exit(1);
  }
};
main();
var server_default = app_default;
export {
  server_default as default
};
//# sourceMappingURL=server.js.map