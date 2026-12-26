import { Router } from "express";
import bookingController from "./booking.controller.js";

const bookingRoute = Router();

bookingRoute.post("/", bookingController.createBooking);
bookingRoute.get("/my", bookingController.getMyBookings);
bookingRoute.get("/slots", bookingController.getPaidSlots);
bookingRoute.get("/:id", bookingController.getBookingById);
bookingRoute.post("/:id/checkout", bookingController.validateForCheckout);
bookingRoute.post("/:id/verify-payment", bookingController.verifyPayment);

export default bookingRoute;
