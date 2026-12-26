import { Request, Response } from "express";
import paymentService from "./payment.service.js";

const getMyPayments = async (req: Request, res: Response) => {
  try {
    const patientId = req.query.patientId as string | undefined;
    if (!patientId) {
      res.status(400).json({ success: false, message: "patientId is required." });
      return;
    }
    const payments = await paymentService.getPatientPayments(patientId);
    res.status(200).json({ success: true, data: payments });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to fetch payments.";
    res.status(500).json({ success: false, message });
  }
};

const getPaymentByBookingId = async (req: Request, res: Response) => {
  try {
    const payment = await paymentService.getPaymentByBookingId(
      req.params.bookingId as string
    );
    if (!payment) {
      res.status(404).json({ success: false, message: "Payment not found." });
      return;
    }
    res.status(200).json({ success: true, data: payment });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to fetch payment.";
    res.status(500).json({ success: false, message });
  }
};

export default {
  getMyPayments,
  getPaymentByBookingId,
};
