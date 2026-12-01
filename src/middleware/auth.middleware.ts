/// <reference path="../types/express.d.ts" />
import { NextFunction, Request, Response } from "express";
import jwt, { JwtPayload } from "jsonwebtoken";
import config from "../config/env";
import AppError from "../utils/AppError";

const auth = (...roles: string[]) => {
  return (req: Request, res: Response, next: NextFunction) => {
    const authHeader = req.headers.authorization;

    if (!authHeader) {
      throw new AppError(401, "Unauthorized access");
    }

    const token = authHeader.startsWith("Bearer ")
      ? authHeader.split(" ")[1]
      : authHeader;

    if (!token) {
      throw new AppError(401, "Unauthorized access");
    }

    let decoded: JwtPayload;
    try {
      decoded = jwt.verify(token, config.jwt_secret) as JwtPayload;
    } catch (err) {
      throw new AppError(401, "Invalid or expired token");
    }

    req.user = { id: decoded.id, role: decoded.role };

    if (roles.length && !roles.includes(decoded.role)) {
      throw new AppError(403, "Forbidden access");
    }

    next();
  };
};

export default auth;
