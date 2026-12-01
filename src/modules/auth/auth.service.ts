import bcrypt from "bcrypt";
import jwt, { SignOptions } from "jsonwebtoken";
import { pool } from "../../config/db";
import config from "../../config/env";
import AppError from "../../utils/AppError";
import { isNonEmptyString } from "../../utils/validation";

const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const signup = async (payload: any) => {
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
  if (role !== undefined && role !== "attendee" && role !== "organizer") {
    errors.push({ field: "role", message: "Role must be attendee or organizer" });
  }
  if (errors.length) {
    throw new AppError(400, "Validation Error", errors);
  }

  const existing = await pool.query("SELECT id FROM users WHERE email = $1", [email]);
  if (existing.rows.length > 0) {
    throw new AppError(409, "Email already registered");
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

const login = async (payload: any) => {
  const { email, password } = payload || {};

  const errors = [];
  if (!isNonEmptyString(email)) {
    errors.push({ field: "email", message: "Email is required" });
  }
  if (!isNonEmptyString(password)) {
    errors.push({ field: "password", message: "Password is required" });
  }
  if (errors.length) {
    throw new AppError(400, "Validation Error", errors);
  }

  const result = await pool.query("SELECT * FROM users WHERE email = $1", [email]);
  const user = result.rows[0];

  if (!user) {
    throw new AppError(401, "Invalid email or password");
  }

  const isMatched = await bcrypt.compare(password, user.password);
  if (!isMatched) {
    throw new AppError(401, "Invalid email or password");
  }

  const token = jwt.sign({ id: user.id, role: user.role }, config.jwt_secret, {
    expiresIn: config.jwt_expires_in as SignOptions["expiresIn"],
  });

  return {
    token,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
    },
  };
};

export const authService = {
  signup,
  login,
};
