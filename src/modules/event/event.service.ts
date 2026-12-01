import { pool } from "../../config/db";
import AppError from "../../utils/AppError";
import { isNonEmptyString, isPositiveInt, isValidDate } from "../../utils/validation";

const updatableFields = [
  "title",
  "description",
  "category",
  "date",
  "location",
  "total_seats",
  "price",
];

const validateEventFields = (payload: any, isUpdate: boolean) => {
  const errors = [];

  for (const field of ["title", "description", "category", "location"]) {
    if (isUpdate && payload[field] === undefined) continue;
    if (!isNonEmptyString(payload[field])) {
      errors.push({ field, message: `${field} is required` });
    }
  }

  if (!(isUpdate && payload.date === undefined) && !isValidDate(payload.date)) {
    errors.push({ field: "date", message: "date must be a valid date" });
  }

  if (!(isUpdate && payload.total_seats === undefined) && !isPositiveInt(payload.total_seats)) {
    errors.push({ field: "total_seats", message: "total_seats must be a number greater than 0" });
  }

  if (
    !(isUpdate && payload.price === undefined) &&
    (typeof payload.price !== "number" || payload.price < 0)
  ) {
    errors.push({ field: "price", message: "price must be 0 or greater" });
  }

  if (errors.length) {
    throw new AppError(400, "Validation Error", errors);
  }
};

const createEvent = async (payload: any, organizerId: number) => {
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

const getAllEvents = async (search?: string) => {
  if (search) {
    const result = await pool.query(
      `SELECT * FROM events
       WHERE title ILIKE $1 OR description ILIKE $1
       ORDER BY created_at DESC`,
      [`%${search}%`]
    );
    return result.rows;
  }

  const result = await pool.query("SELECT * FROM events ORDER BY created_at DESC");
  return result.rows;
};

const getSingleEvent = async (id: number) => {
  const result = await pool.query("SELECT * FROM events WHERE id = $1", [id]);
  const event = result.rows[0];

  if (!event) {
    throw new AppError(404, "Event not found");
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
    updated_at,
  };
};

const updateEvent = async (id: number, payload: any, userId: number) => {
  const eventResult = await pool.query("SELECT * FROM events WHERE id = $1", [id]);
  const event = eventResult.rows[0];

  if (!event) {
    throw new AppError(404, "Event not found");
  }
  if (event.organizer_id !== userId) {
    throw new AppError(403, "You can only update your own events");
  }

  const data = payload || {};
  const fields = updatableFields.filter((field) => data[field] !== undefined);

  if (fields.length === 0) {
    throw new AppError(400, "At least one field is required to update");
  }

  validateEventFields(data, true);

  const setParts: string[] = [];
  const values: any[] = [];

  fields.forEach((field) => {
    values.push(data[field]);
    setParts.push(`${field} = $${values.length}`);
  });

  if (data.total_seats !== undefined) {
    const soldResult = await pool.query(
      `SELECT COALESCE(SUM(tickets_booked), 0)::int AS sold
       FROM bookings WHERE event_id = $1 AND status = 'confirmed'`,
      [id]
    );
    const sold = soldResult.rows[0].sold;
    const newAvailable = data.total_seats - sold;

    if (newAvailable < 0) {
      throw new AppError(400, "total_seats cannot be lower than tickets already sold");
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

const deleteEvent = async (id: number, userId: number) => {
  const eventResult = await pool.query("SELECT * FROM events WHERE id = $1", [id]);
  const event = eventResult.rows[0];

  if (!event) {
    throw new AppError(404, "Event not found");
  }
  if (event.organizer_id !== userId) {
    throw new AppError(403, "You can only delete your own events");
  }

  const bookingResult = await pool.query(
    "SELECT id FROM bookings WHERE event_id = $1 AND status = 'confirmed' LIMIT 1",
    [id]
  );
  if (bookingResult.rows.length > 0) {
    throw new AppError(400, "Cannot delete event with confirmed bookings");
  }

  await pool.query("DELETE FROM events WHERE id = $1", [id]);
};

export const eventService = {
  createEvent,
  getAllEvents,
  getSingleEvent,
  updateEvent,
  deleteEvent,
};
