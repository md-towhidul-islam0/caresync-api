import { Router } from "express";
import paymentController from "./payment.controller.js";

const paymentRoute = Router();

paymentRoute.get("/my", paymentController.getMyPayments);
paymentRoute.get("/booking/:bookingId", paymentController.getPaymentByBookingId);

export default paymentRoute;
