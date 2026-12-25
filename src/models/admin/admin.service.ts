import { ObjectId } from "mongodb";
import { mongoClient, trainDatabase } from "../../config/db";
import {
  applyClinicCollection,
  applyDoctorCollection,
} from "../verification/verification.model";
import { ServiceError } from "../verification/verification.service";

export async function getAllVerifications() {
  const [doctorApps, clinicApps] = await Promise.all([
    applyDoctorCollection.find({}).sort({ submittedAt: -1 }).toArray(),
    applyClinicCollection.find({}).sort({ submittedAt: -1 }).toArray(),
  ]);

  return {
    doctorApplications: doctorApps.map((doc) => ({
      ...doc,
      id: doc._id.toString(),
      _id: undefined,
    })),
    clinicApplications: clinicApps.map((doc) => ({
      ...doc,
      id: doc._id.toString(),
      _id: undefined,
    })),
  };
}

export async function reviewVerification(
  reviewerId: string,
  body: Record<string, unknown>
) {
  const targetType = body.targetType;
  const id = String(body.id ?? "").trim();
  const decision = body.decision;
  const reviewNote = body.reviewNote ? String(body.reviewNote).trim() : undefined;

  if (
    (targetType !== "doctor" && targetType !== "clinic") ||
    !ObjectId.isValid(id) ||
    (decision !== "approved" && decision !== "rejected")
  ) {
    throw new ServiceError(400, "Invalid verification decision payload.");
  }

  const objectId = new ObjectId(id);
  const sourceCollectionName =
    targetType === "doctor" ? "applydoctor" : "applyclinic";
  const targetCollectionName = targetType === "doctor" ? "doctor" : "clinic";
  const now = new Date();

  if (decision === "rejected") {
    const result = await trainDatabase
      .collection(sourceCollectionName)
      .findOneAndUpdate(
        { _id: objectId, status: "pending" },
        {
          $set: {
            status: "rejected",
            reviewedBy: reviewerId,
            reviewedAt: now,
            ...(reviewNote ? { reviewNote } : {}),
            updatedAt: now,
          },
        },
        { returnDocument: "after" }
      );

    if (!result) {
      const existing = await trainDatabase
        .collection(sourceCollectionName)
        .findOne({ _id: objectId }, { projection: { status: 1 } });
      if (!existing) {
        throw new ServiceError(404, "Application not found.");
      }
      throw new ServiceError(409, `Application is already ${existing.status}.`);
    }

    return {
      statusCode: 200,
      body: {
        success: true,
        data: { id, targetType, status: "rejected" },
      },
    };
  }

  const mongoSession = mongoClient.startSession();
  try {
    let outcomeStatus = 200;
    let outcomeBody: Record<string, unknown> = {
      success: true,
      data: { id, targetType, status: "approved" },
    };

    await mongoSession.withTransaction(async () => {
      const sourceCol = trainDatabase.collection(sourceCollectionName);
      const targetCol = trainDatabase.collection(targetCollectionName);

      const app = await sourceCol.findOne(
        { _id: objectId },
        { session: mongoSession }
      );

      if (!app) {
        outcomeStatus = 404;
        outcomeBody = { success: false, message: "Application not found." };
        return;
      }

      if (app.status !== "pending") {
        outcomeStatus = 409;
        outcomeBody = {
          success: false,
          message: `Application is already ${app.status}.`,
        };
        return;
      }

      if (targetType === "doctor") {
        await targetCol.insertOne(
          {
            userId: app.userId,
            applicationId: app._id,
            name: app.fullName,
            email: app.email,
            phone: app.phone,
            specialtySlug: app.specialtySlug,
            specialtyName: app.specialtyName,
            qualifications: app.qualifications,
            licenseNumber: app.licenseNumber,
            experienceYears: app.experienceYears,
            consultationFee: app.consultationFee,
            workplace: app.workplace,
            workingArea: app.workingArea,
            bio: app.bio ?? "",
            image: app.image ?? null,
            verificationStatus: "approved",
            isSpecialistVerified: false,
            isSuspended: false,
            searchCount: 0,
            approvedAt: now,
            approvedBy: reviewerId,
            createdAt: now,
            updatedAt: now,
          },
          { session: mongoSession }
        );
      } else {
        await targetCol.insertOne(
          {
            userId: app.userId,
            applicationId: app._id,
            clinicName: app.clinicName,
            ownerName: app.ownerName,
            email: app.email,
            phone: app.phone,
            registrationNumber: app.registrationNumber,
            tradeLicenseNumber: app.tradeLicenseNumber,
            address: app.address,
            city: app.city,
            district: app.district,
            area: app.area,
            division: app.division,
            services: app.services ?? [],
            description: app.description ?? "",
            logoUrl: app.logoUrl ?? null,
            verificationStatus: "approved",
            isSuspended: false,
            approvedAt: now,
            approvedBy: reviewerId,
            createdAt: now,
            updatedAt: now,
          },
          { session: mongoSession }
        );
      }

      if (app.userId && ObjectId.isValid(String(app.userId))) {
        await trainDatabase.collection("user").updateOne(
          { _id: new ObjectId(String(app.userId)) },
          {
            $set: {
              isVerified: true,
              verificationStatus: "approve",
              updatedAt: now,
            },
          },
          { session: mongoSession }
        );
      }

      await sourceCol.deleteOne({ _id: objectId }, { session: mongoSession });
    });

    return { statusCode: outcomeStatus, body: outcomeBody };
  } catch (err: unknown) {
    if ((err as { code?: number }).code === 11000) {
      throw new ServiceError(
        409,
        "An approved profile already exists for this user."
      );
    }
    throw new ServiceError(
      500,
      "Transaction failed while approving application."
    );
  } finally {
    await mongoSession.endSession();
  }
}

export async function getAdminOverview() {
  const paymentCol = trainDatabase.collection("payment");
  const bookingCol = trainDatabase.collection("booking");
  const userCol = trainDatabase.collection("user");
  const doctorCol = trainDatabase.collection("doctor");

  const now = new Date();
  const todayStr = now.toISOString().slice(0, 10);
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

  const [
    revenueAgg,
    totalUsers,
    newUsersCount,
    activeAppointments,
    appointmentsToday,
    verifiedDoctors,
    pendingDoctorApps,
    pendingClinicApps,
    monthlyPayments,
    topSpecialtiesAgg,
    recentPayments,
  ] = await Promise.all([
    paymentCol
      .aggregate<{ total: number }>([
        { $match: { paymentStatus: "paid" } },
        { $group: { _id: null, total: { $sum: "$amount" } } },
      ])
      .toArray(),
    userCol.countDocuments({}),
    userCol.countDocuments({ createdAt: { $gte: thirtyDaysAgo } }),
    bookingCol.countDocuments({
      bookingStatus: { $in: ["confirmed", "pending"] },
    }),
    bookingCol.countDocuments({
      appointmentDate: todayStr,
      bookingStatus: { $nin: ["cancelled", "expired"] },
    }),
    doctorCol.countDocuments({}),
    applyDoctorCollection.countDocuments({ status: "pending" }),
    applyClinicCollection.countDocuments({ status: "pending" }),
    paymentCol
      .aggregate<{ _id: { year: number; month: number }; revenue: number; bookings: number }>([
        { $match: { paymentStatus: "paid" } },
        {
          $group: {
            _id: {
              year: { $year: { $ifNull: ["$paidAt", "$createdAt"] } },
              month: { $month: { $ifNull: ["$paidAt", "$createdAt"] } },
            },
            revenue: { $sum: "$amount" },
            bookings: { $sum: 1 },
          },
        },
        { $sort: { "_id.year": -1, "_id.month": -1 } },
        { $limit: 6 },
      ])
      .toArray(),
    bookingCol
      .aggregate<{ _id: string; appointments: number; revenue: number }>([
        { $match: { bookingStatus: { $nin: ["cancelled", "expired"] } } },
        {
          $group: {
            _id: { $ifNull: ["$specialty", "General"] },
            appointments: { $sum: 1 },
            revenue: {
              $sum: {
                $cond: [{ $eq: ["$paymentStatus", "paid"] }, "$consultationFee", 0],
              },
            },
          },
        },
        { $sort: { appointments: -1 } },
        { $limit: 5 },
      ])
      .toArray(),
    paymentCol.find({}).sort({ paidAt: -1, createdAt: -1 }).limit(5).toArray(),
  ]);

  const totalRevenue = revenueAgg[0]?.total ?? 0;
  const userGrowthPercent =
    totalUsers > 0 ? Math.round((newUsersCount / totalUsers) * 100) : 0;

  const monthNames = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
  ];
  const monthlyRevenue = monthlyPayments
    .slice()
    .reverse()
    .map((m) => ({
      month: monthNames[(m._id.month - 1 + 12) % 12] ?? "N/A",
      revenue: m.revenue,
      bookings: m.bookings,
    }));

  const latestMonthRev = monthlyRevenue[monthlyRevenue.length - 1]?.revenue ?? 0;
  const prevMonthRev = monthlyRevenue[monthlyRevenue.length - 2]?.revenue ?? 0;
  const revenueGrowthPercent =
    prevMonthRev > 0
      ? Math.round(((latestMonthRev - prevMonthRev) / prevMonthRev) * 100)
      : 0;

  const topSpecialties = topSpecialtiesAgg.map((s) => ({
    specialty: s._id || "General",
    appointments: s.appointments,
    revenue: s.revenue,
  }));

  const recentTransactions = recentPayments.map((p) => ({
    id: p._id.toString(),
    transactionId: String(p.bookingReference || p._id.toString()),
    patient: {
      name: String(p.patientName ?? "Patient"),
      email: String(p.patientEmail ?? ""),
    },
    doctor: {
      name: String(p.doctorName ?? "Doctor"),
      specialty: "",
    },
    amount: Number(p.amount ?? 0),
    method: (p.paymentMethod === "sslcommerz" ? "SSLCommerz" : "Stripe") as
      | "Stripe"
      | "SSLCommerz",
    status: p.paymentStatus === "paid" ? "Completed" : "Pending",
    date: (p.paidAt ?? p.createdAt ?? new Date()).toISOString(),
  }));

  return {
    stats: {
      totalRevenue,
      revenueGrowthPercent,
      totalUsers,
      userGrowthPercent,
      activeAppointments,
      appointmentsToday,
      verifiedDoctors,
      pendingApplications: pendingDoctorApps + pendingClinicApps,
    },
    monthlyRevenue,
    topSpecialties,
    recentTransactions,
  };
}

export async function getAdminUsers() {
  const users = await trainDatabase
    .collection("user")
    .find({})
    .sort({ createdAt: -1 })
    .toArray();

  return users.map((u) => ({
    id: u._id.toString(),
    name: String(u.name ?? "Unnamed User"),
    email: String(u.email ?? ""),
    phone: String(u.phone ?? "N/A"),
    role: (u.role === "admin" || u.role === "doctor" ? u.role : "patient") as
      | "patient"
      | "doctor"
      | "admin",
    accountStatus: (u.accountStatus === "suspended" ? "suspended" : "active") as
      | "active"
      | "suspended",
    joinedAt: (u.createdAt ? new Date(u.createdAt) : new Date()).toISOString(),
  }));
}

export async function updateUserStatus(userId: string, accountStatus: string) {
  if (!ObjectId.isValid(userId)) {
    throw new ServiceError(400, "Invalid user ID.");
  }
  if (accountStatus !== "active" && accountStatus !== "suspended") {
    throw new ServiceError(400, "Invalid account status.");
  }

  const result = await trainDatabase.collection("user").findOneAndUpdate(
    { _id: new ObjectId(userId) },
    { $set: { accountStatus, updatedAt: new Date() } },
    { returnDocument: "after" }
  );

  if (!result) {
    throw new ServiceError(404, "User not found.");
  }

  return {
    id: result._id.toString(),
    accountStatus: result.accountStatus,
  };
}

export async function getAdminTransactions() {
  const payments = await trainDatabase
    .collection("payment")
    .find({})
    .sort({ paidAt: -1, createdAt: -1 })
    .toArray();

  return payments.map((p) => ({
    id: p._id.toString(),
    transactionId: String(p.bookingReference || p._id.toString()),
    bookingReference: String(p.bookingReference ?? ""),
    patient: {
      name: String(p.patientName ?? "Patient"),
      email: String(p.patientEmail ?? ""),
    },
    doctor: {
      name: String(p.doctorName ?? "Doctor"),
      specialty: "",
    },
    amount: Number(p.amount ?? 0),
    currency: String(p.currency ?? "BDT"),
    method: (p.paymentMethod === "sslcommerz" ? "SSLCommerz" : "Stripe") as
      | "Stripe"
      | "SSLCommerz",
    status: (p.paymentStatus === "paid" ? "Completed" : "Pending") as
      | "Completed"
      | "Pending"
      | "Refunded"
      | "Failed",
    date: (p.paidAt ?? p.createdAt ?? new Date()).toISOString(),
  }));
}
