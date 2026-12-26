import { Request, Response } from "express";
import { AuthenticatedRequest } from "../../middleware/auth.middleware.js";
import bookingService, { BookingError } from "./booking.service.js";

const handleError = (res: Response, err: unknown, fallback: string) => {
  if (err instanceof BookingError) {
    res.status(err.statusCode).json({ success: false, message: err.message });
    return;
  }
  const message = err instanceof Error ? err.message : fallback;
  res.status(500).json({ success: false, message });
};

const createBooking = async (req: AuthenticatedRequest, res: Response) => {
  try {
    const patientId = req.user?.id || req.body?.patientId;
    if (!patientId) {
      res.status(400).json({ success: false, message: "patientId is required." });
      return;
    }
    const booking = await bookingService.createBooking(
      {
        id: String(patientId),
        name: req.user?.name || req.body?.patientName,
        email: req.user?.email || req.body?.patientEmail,
      },
      req.body
    );
    res.status(201).json({ success: true, data: booking });
  } catch (err) {
    handleError(res, err, "Failed to create booking.");
  }
};

const getMyBookings = async (req: AuthenticatedRequest, res: Response) => {
  try {
    const patientId = req.user?.id || (req.query.patientId as string | undefined);
    if (!patientId) {
      res.status(400).json({ success: false, message: "patientId is required." });
      return;
    }
    const bookings = await bookingService.getPatientBookings(String(patientId));
    res.status(200).json({ success: true, data: bookings });
  } catch (err) {
    handleError(res, err, "Failed to fetch bookings.");
  }
};

const getBookingById = async (req: AuthenticatedRequest, res: Response) => {
  try {
    const patientId = req.user?.id || (req.query.patientId as string | undefined);
    const booking = await bookingService.getBookingById(
      req.params.id as string,
      patientId
    );
    res.status(200).json({ success: true, data: booking });
  } catch (err) {
    handleError(res, err, "Failed to fetch booking.");
  }
};

const validateForCheckout = async (req: AuthenticatedRequest, res: Response) => {
  try {
    const patientId = req.user?.id || req.body?.patientId;
    const booking = await bookingService.validateBookingForPayment(
      req.params.id as string,
      patientId,
      req.body?.paymentMethod
    );
    res.status(200).json({ success: true, data: booking });
  } catch (err) {
    handleError(res, err, "Booking is not eligible for payment.");
  }
};

const verifyPayment = async (req: Request, res: Response) => {
  try {
    const internalSecret = process.env.INTERNAL_API_SECRET;
    if (
      internalSecret &&
      req.headers["x-internal-secret"] !== internalSecret
    ) {
      res.status(403).json({ success: false, message: "Forbidden." });
      return;
    }

    const booking = await bookingService.markBookingPaid(
      req.params.id as string,
      {
        stripeSessionId: req.body?.stripeSessionId,
        stripePaymentIntentId: req.body?.stripePaymentIntentId,
        paymentMethod: req.body?.paymentMethod,
      }
    );
    res.status(200).json({ success: true, data: booking });
  } catch (err) {
    handleError(res, err, "Failed to verify payment.");
  }
};

const getPaidSlots = async (req: Request, res: Response) => {
  try {
    const scheduleId = req.query.scheduleId as string;
    const appointmentDate = req.query.appointmentDate as string;
    const slots = await bookingService.getPaidSlots(scheduleId, appointmentDate);
    res.status(200).json({ success: true, data: slots });
  } catch (err) {
    handleError(res, err, "Failed to fetch booked slots.");
  }
};

export default {
  createBooking,
  getMyBookings,
  getBookingById,
  validateForCheckout,
  verifyPayment,
  getPaidSlots,
};
