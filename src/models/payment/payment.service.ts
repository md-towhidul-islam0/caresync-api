import { BookingDocument, PaymentMethod } from "../booking/booking.model.js";
import { PaymentDocument, paymentCollection } from "./payment.model.js";

const recordPayment = async (
  booking: BookingDocument,
  details: {
    stripeSessionId?: string;
    stripePaymentIntentId?: string;
    paymentMethod?: PaymentMethod;
  }
): Promise<PaymentDocument | null> => {
  if (!booking._id) return null;

  const bookingId = booking._id.toString();
  const paidAt = booking.paidAt ? new Date(booking.paidAt) : new Date();

  await paymentCollection.updateOne(
    { bookingId },
    {
      $setOnInsert: {
        bookingId,
        bookingReference: booking.bookingReference,
        patientId: booking.patientId,
        patientName: booking.patientName,
        patientEmail: booking.patientEmail,
        doctorId: booking.doctorId,
        doctorName: booking.doctorName,
        amount: booking.consultationFee,
        currency: booking.currency,
        paymentMethod: details.paymentMethod || booking.paymentMethod || "stripe",
        paymentStatus: "paid",
        ...(details.stripeSessionId
          ? { stripeSessionId: details.stripeSessionId }
          : {}),
        ...(details.stripePaymentIntentId
          ? { stripePaymentIntentId: details.stripePaymentIntentId }
          : {}),
        paidAt,
        createdAt: new Date(),
      },
    },
    { upsert: true }
  );

  return paymentCollection.findOne({ bookingId });
};

const getPatientPayments = async (
  patientId: string
): Promise<PaymentDocument[]> => {
  return paymentCollection
    .find({ patientId })
    .sort({ paidAt: -1 })
    .toArray();
};

const getPaymentByBookingId = async (
  bookingId: string
): Promise<PaymentDocument | null> => {
  return paymentCollection.findOne({ bookingId });
};

export default {
  recordPayment,
  getPatientPayments,
  getPaymentByBookingId,
};
