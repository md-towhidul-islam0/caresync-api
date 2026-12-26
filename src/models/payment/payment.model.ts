import { ObjectId } from "mongodb";
import { trainDatabase } from "../../config/db.js";
import { PaymentMethod } from "../booking/booking.model.js";

export interface PaymentDocument {
  _id?: ObjectId;
  bookingId: string;
  bookingReference: string;
  patientId: string;
  patientName: string;
  patientEmail: string;
  doctorId: string;
  doctorName: string;
  amount: number;
  currency: "BDT";
  paymentMethod: PaymentMethod;
  paymentStatus: "paid";
  stripeSessionId?: string;
  stripePaymentIntentId?: string;
  paidAt: Date;
  createdAt: Date;
}

export const paymentCollection =
  trainDatabase.collection<PaymentDocument>("payment");

export async function ensurePaymentIndexes(): Promise<void> {
  await paymentCollection.createIndex({ bookingId: 1 }, { unique: true });
  await paymentCollection.createIndex({ patientId: 1, paidAt: -1 });
  await paymentCollection.createIndex(
    { stripeSessionId: 1 },
    { sparse: true }
  );
}
