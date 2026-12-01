import { NextFunction, Request, Response } from "express";
import AppError from "../utils/AppError";

const errorHandler = (
  err: any,
  req: Request,
  res: Response,
  next: NextFunction
) => {
  if (err instanceof AppError) {
    const body: any = { success: false, message: err.message };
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

  // unique violation from postgres
  if (err.code === "23505") {
    res.status(409).json({ success: false, message: "Duplicate value" });
    return;
  }

  console.log(err);
  res.status(500).json({ success: false, message: "Something went wrong" });
};

export default errorHandler;
