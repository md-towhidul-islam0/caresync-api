import { ObjectId } from "mongodb";
import { trainDatabase } from "../../config/db.js";
import { scheduleCollection } from "../schedule/schedule.model.js";
import {
  BookingDocument,
  ConsultationType,
  PaymentMethod,
  bookingCollection,
} from "./booking.model.js";
import paymentService from "../payment/payment.service.js";

const PAYMENT_EXPIRATION_MINUTES = Number(
  process.env.BOOKING_PAYMENT_EXPIRATION_MINUTES || 15
);

const WEEKDAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

function toMinutes(time24: string): number {
  const [h, m] = time24.split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return -1;
  return h * 60 + m;
}

function fromMinutes(total: number): string {
  const h = Math.floor(total / 60) % 24;
  const m = total % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function generateBookingReference(): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const randPart = Math.random().toString(36).substring(2, 8).toUpperCase();
  return `HH-${datePart}-${randPart}`;
}

export interface CreateBookingInput {
  scheduleId: string;
  appointmentDate: string;
  startTime: string;
  patientName?: string;
  patientEmail?: string;
  patientPhone: string;
  consultationType?: ConsultationType;
  paymentMethod?: PaymentMethod;
}

export interface AuthenticatedPatient {
  id: string;
  name?: string;
  email?: string;
}

export class BookingError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
  }
}

async function syncExpiredStatus(
  booking: BookingDocument
): Promise<BookingDocument> {
  if (
    booking.paymentStatus === "unpaid" &&
    booking.bookingStatus !== "expired" &&
    new Date() > new Date(booking.expiresAt)
  ) {
    await bookingCollection.updateOne(
      { _id: booking._id, paymentStatus: "unpaid" },
      { $set: { bookingStatus: "expired", updatedAt: new Date() } }
    );
    return { ...booking, bookingStatus: "expired" };
  }
  return booking;
}

const createBooking = async (
  patient: AuthenticatedPatient,
  input: CreateBookingInput
): Promise<BookingDocument> => {
  const { scheduleId, appointmentDate, startTime, patientPhone } = input;

  if (!scheduleId || !ObjectId.isValid(scheduleId)) {
    throw new BookingError("Valid scheduleId is required.", 400);
  }
  if (!appointmentDate || !/^\d{4}-\d{2}-\d{2}$/.test(appointmentDate)) {
    throw new BookingError("Valid appointmentDate (YYYY-MM-DD) is required.", 400);
  }
  if (!startTime || !/^\d{2}:\d{2}$/.test(startTime)) {
    throw new BookingError("Valid startTime (HH:mm) is required.", 400);
  }
  if (!patientPhone || patientPhone.trim().length < 6) {
    throw new BookingError("Valid phone number is required.", 400);
  }

  const schedule = await scheduleCollection.findOne({
    _id: new ObjectId(scheduleId),
  });
  if (!schedule) {
    throw new BookingError("Schedule not found.", 404);
  }
  if (schedule.isActive === false) {
    throw new BookingError("This schedule is currently inactive.", 400);
  }

  // Check capacity for this schedule & date (count paid or non-expired unpaid bookings)
  const maxPatients =
    typeof schedule.maxPatients === "number" && schedule.maxPatients > 0
      ? schedule.maxPatients
      : null;

  if (maxPatients !== null) {
    const now = new Date();
    const activeCount = await bookingCollection.countDocuments({
      scheduleId,
      appointmentDate,
      $or: [
        { paymentStatus: "paid" },
        {
          paymentStatus: "unpaid",
          bookingStatus: { $ne: "expired" },
          expiresAt: { $gt: now },
        },
      ],
    });
    if (activeCount >= maxPatients) {
      throw new BookingError(
        "Maximum patient capacity reached for this schedule on the selected date.",
        409
      );
    }
  }

  // Prevent duplicate unpaid/paid booking for the same patient, schedule, date, and time
  const existing = await bookingCollection.findOne({
    patientId: patient.id,
    scheduleId,
    appointmentDate,
    startTime,
    $or: [
      { paymentStatus: "paid" },
      {
        paymentStatus: "unpaid",
        bookingStatus: { $ne: "expired" },
        expiresAt: { $gt: new Date() },
      },
    ],
  });
  if (existing) {
    return existing;
  }

  // Resolve doctor information from doctor collection
  const doctorIdStr = String(schedule.doctorId || "");
  let doctorName = String(schedule.doctorName || "Doctor");
  let specialty = String(schedule.specialty || "General Practice");

  if (doctorIdStr) {
    const doctorCollection = trainDatabase.collection("doctor");
    const doctorQuery = ObjectId.isValid(doctorIdStr)
      ? { $or: [{ _id: new ObjectId(doctorIdStr) }, { userId: doctorIdStr }] }
      : { userId: doctorIdStr };
    const doctorDoc = await doctorCollection.findOne(doctorQuery);
    if (doctorDoc) {
      doctorName = String(doctorDoc.name || doctorDoc.name || doctorName);
      specialty = String(
        doctorDoc.specialty || doctorDoc.department || specialty
      );
    }
  }

  const visitDuration =
    typeof schedule.duration === "number" && schedule.duration > 0
      ? schedule.duration
      : 30;
  const startMins = toMinutes(startTime);
  const endTime =
    startMins >= 0 ? fromMinutes(startMins + visitDuration) : String(schedule.endTime || startTime);

  const parsedDate = new Date(`${appointmentDate}T00:00:00`);
  const weekday = Number.isNaN(parsedDate.getTime())
    ? ""
    : WEEKDAYS[parsedDate.getDay()];

  const scheduleType = String(schedule.consultationType || "in_person");
  const consultationType: ConsultationType =
    scheduleType === "online"
      ? "online"
      : scheduleType === "both" && input.consultationType === "online"
        ? "online"
        : "in_person";

  // Calculate fee on the backend, never trust frontend
  const consultationFee =
    typeof schedule.fee === "number" && schedule.fee >= 0 ? schedule.fee : 0;

  const now = new Date();
  const expiresAt = new Date(
    now.getTime() + PAYMENT_EXPIRATION_MINUTES * 60 * 1000
  );

  const bookingDoc: BookingDocument = {
    bookingReference: generateBookingReference(),
    patientId: patient.id,
    patientName: (input.patientName || patient.name || "Patient").trim(),
    patientEmail: (input.patientEmail || patient.email || "").trim(),
    patientPhone: patientPhone.trim(),
    doctorId: doctorIdStr,
    doctorName,
    specialty,
    scheduleId,
    clinicName: String(schedule.clinicName || ""),
    chamberAddress: String(schedule.clinicAddress || ""),
    consultationType,
    appointmentDate,
    weekday,
    startTime,
    endTime,
    visitDuration,
    consultationFee,
    currency: "BDT",
    paymentStatus: "unpaid",
    bookingStatus: "pending",
    paymentMethod: input.paymentMethod === "sslcommerz" ? "sslcommerz" : "stripe",
    createdAt: now,
    expiresAt,
  };

  const result = await bookingCollection.insertOne(bookingDoc);
  return { ...bookingDoc, _id: result.insertedId };
};

const getBookingById = async (
  bookingId: string,
  patientId?: string
): Promise<BookingDocument> => {
  if (!ObjectId.isValid(bookingId)) {
    throw new BookingError("Invalid booking ID.", 400);
  }
  const booking = await bookingCollection.findOne({
    _id: new ObjectId(bookingId),
  });
  if (!booking) {
    throw new BookingError("Booking not found.", 404);
  }
  if (patientId && booking.patientId !== patientId) {
    throw new BookingError("You are not authorized to view this booking.", 403);
  }
  return syncExpiredStatus(booking);
};

const getPatientBookings = async (
  patientId: string
): Promise<BookingDocument[]> => {
  const bookings = await bookingCollection
    .find({ patientId })
    .sort({ createdAt: -1 })
    .toArray();
  return Promise.all(bookings.map(syncExpiredStatus));
};

const validateBookingForPayment = async (
  bookingId: string,
  patientId?: string,
  paymentMethod: PaymentMethod = "stripe"
): Promise<BookingDocument> => {
  const booking = await getBookingById(bookingId, patientId);

  if (booking.paymentStatus === "paid") {
    throw new BookingError("This booking has already been paid.", 409);
  }
  if (
    booking.bookingStatus === "expired" ||
    new Date() > new Date(booking.expiresAt)
  ) {
    throw new BookingError(
      "Payment time has expired for this booking.",
      410
    );
  }
  if (paymentMethod === "sslcommerz") {
    throw new BookingError("SSLCommerz payment is coming soon.", 400);
  }
  return booking;
};

const markBookingPaid = async (
  bookingId: string,
  details: {
    stripeSessionId?: string;
    stripePaymentIntentId?: string;
    paymentMethod?: PaymentMethod;
  }
): Promise<BookingDocument> => {
  if (!ObjectId.isValid(bookingId)) {
    throw new BookingError("Invalid booking ID.", 400);
  }

  const existing = await bookingCollection.findOne({
    _id: new ObjectId(bookingId),
  });
  if (!existing) {
    throw new BookingError("Booking not found.", 404);
  }

  // Idempotent: if already paid, ensure payment record exists and return as-is
  if (existing.paymentStatus === "paid") {
    await paymentService.recordPayment(existing, details);
    return existing;
  }

  const now = new Date();
  const updated = await bookingCollection.findOneAndUpdate(
    { _id: new ObjectId(bookingId), paymentStatus: "unpaid" },
    {
      $set: {
        paymentStatus: "paid",
        bookingStatus: "confirmed",
        paymentMethod: details.paymentMethod || "stripe",
        ...(details.stripeSessionId
          ? { stripeSessionId: details.stripeSessionId }
          : {}),
        ...(details.stripePaymentIntentId
          ? { stripePaymentIntentId: details.stripePaymentIntentId }
          : {}),
        paidAt: now,
        updatedAt: now,
      },
    },
    { returnDocument: "after" }
  );

  if (!updated) {
    const refetched = await bookingCollection.findOne({
      _id: new ObjectId(bookingId),
    });
    if (refetched) {
      await paymentService.recordPayment(refetched, details);
      return refetched;
    }
    throw new BookingError("Failed to update booking payment status.", 500);
  }

  await paymentService.recordPayment(updated, details);
  return updated;
};

const getPaidSlots = async (
  scheduleId: string,
  appointmentDate: string
): Promise<string[]> => {
  if (!scheduleId || !appointmentDate) return [];
  const paidBookings = await bookingCollection
    .find(
      { scheduleId, appointmentDate, paymentStatus: "paid" },
      { projection: { startTime: 1 } }
    )
    .toArray();
  return paidBookings.map((b) => b.startTime);
};

export default {
  createBooking,
  getBookingById,
  getPatientBookings,
  validateBookingForPayment,
  markBookingPaid,
  getPaidSlots,
};
