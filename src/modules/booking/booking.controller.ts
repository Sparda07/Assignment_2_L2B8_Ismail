import { Request, Response } from "express";
import { bookingService } from "./booking.service";
import { parseId } from "../../utils/validation";

const createBooking = async (req: Request, res: Response) => {
  const result = await bookingService.createBooking(req.body, req.user!.id);
  res.status(201).json({
    success: true,
    message: "Tickets booked successfully",
    data: result,
  });
};

const getMyBookings = async (req: Request, res: Response) => {
  const result = await bookingService.getMyBookings(req.user!.id);
  res.status(200).json({
    success: true,
    message: "Bookings retrieved successfully",
    data: result,
  });
};

const cancelBooking = async (req: Request, res: Response) => {
  const id = parseId(req.params.id);
  const result = await bookingService.cancelBooking(id, req.user!.id);
  res.status(200).json({
    success: true,
    message: "Booking cancelled successfully",
    data: result,
  });
};

export const bookingController = {
  createBooking,
  getMyBookings,
  cancelBooking,
};
