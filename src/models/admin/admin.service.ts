import { ObjectId } from "mongodb";
import { mongoClient, trainDatabase } from "../../config/db.js";
import {
  applyClinicCollection,
  applyDoctorCollection,
} from "../verification/verification.model.js";
import { ServiceError } from "../verification/verification.service.js";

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
            name: app.name,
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
    paymentFacet,
    bookingFacet,
    userFacet,
    verifiedDoctors,
    pendingDoctorApps,
    pendingClinicApps,
  ] = await Promise.all([
    paymentCol
      .aggregate<{
        totalRevenue: { total: number }[];
        monthlyRevenue: {
          _id: { year: number; month: number };
          revenue: number;
          bookings: number;
        }[];
        recentTransactions: {
          id: string;
          transactionId: string;
          patient: { name: string; email: string };
          appointment: { doctorName: string; specialty: string; date: string };
          amount: number;
          method: "Stripe" | "SSLCommerz";
          status: string;
          date: string;
        }[];
      }>([
        {
          $facet: {
            totalRevenue: [
              { $match: { paymentStatus: "paid" } },
              { $group: { _id: null, total: { $sum: "$amount" } } },
            ],
            monthlyRevenue: [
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
            ],
            recentTransactions: [
              { $sort: { paidAt: -1, createdAt: -1 } },
              { $limit: 5 },
              {
                $lookup: {
                  from: "booking",
                  localField: "bookingReference",
                  foreignField: "bookingReference",
                  as: "bookingInfo",
                },
              },
              {
                $unwind: {
                  path: "$bookingInfo",
                  preserveNullAndEmptyArrays: true,
                },
              },
              {
                $project: {
                  _id: 0,
                  id: { $toString: "$_id" },
                  transactionId: {
                    $ifNull: ["$bookingReference", { $toString: "$_id" }],
                  },
                  patient: {
                    name: { $ifNull: ["$patientName", "Patient"] },
                    email: { $ifNull: ["$patientEmail", ""] },
                  },
                  appointment: {
                    doctorName: { $ifNull: ["$doctorName", "Doctor"] },
                    specialty: { $ifNull: ["$bookingInfo.specialty", "General"] },
                    date: {
                      $dateToString: {
                        format: "%Y-%m-%d",
                        date: { $ifNull: ["$paidAt", "$createdAt"] },
                      },
                    },
                  },
                  amount: { $ifNull: ["$amount", 0] },
                  method: {
                    $cond: [
                      { $eq: ["$paymentMethod", "sslcommerz"] },
                      "SSLCommerz",
                      "Stripe",
                    ],
                  },
                  status: {
                    $cond: [
                      { $eq: ["$paymentStatus", "paid"] },
                      "Completed",
                      "Pending",
                    ],
                  },
                  date: {
                    $dateToString: {
                      format: "%Y-%m-%dT%H:%M:%S.%LZ",
                      date: { $ifNull: ["$paidAt", "$createdAt"] },
                    },
                  },
                },
              },
            ],
          },
        },
      ])
      .toArray(),
    bookingCol
      .aggregate<{
        activeAppointments: { count: number }[];
        appointmentsToday: { count: number }[];
        topSpecialties: { specialty: string; appointments: number; revenue: number }[];
      }>([
        {
          $facet: {
            activeAppointments: [
              { $match: { bookingStatus: { $in: ["confirmed", "pending"] } } },
              { $count: "count" },
            ],
            appointmentsToday: [
              {
                $match: {
                  appointmentDate: todayStr,
                  bookingStatus: { $nin: ["cancelled", "expired"] },
                },
              },
              { $count: "count" },
            ],
            topSpecialties: [
              { $match: { bookingStatus: { $nin: ["cancelled", "expired"] } } },
              {
                $group: {
                  _id: { $ifNull: ["$specialty", "General"] },
                  appointments: { $sum: 1 },
                  revenue: {
                    $sum: {
                      $cond: [
                        { $eq: ["$paymentStatus", "paid"] },
                        "$consultationFee",
                        0,
                      ],
                    },
                  },
                },
              },
              { $sort: { appointments: -1 } },
              { $limit: 5 },
              {
                $project: {
                  _id: 0,
                  specialty: "$_id",
                  appointments: 1,
                  revenue: 1,
                },
              },
            ],
          },
        },
      ])
      .toArray(),
    userCol
      .aggregate<{ totalUsers: number; newUsersCount: number }>([
        {
          $group: {
            _id: null,
            totalUsers: { $sum: 1 },
            newUsersCount: {
              $sum: {
                $cond: [{ $gte: ["$createdAt", thirtyDaysAgo] }, 1, 0],
              },
            },
          },
        },
      ])
      .toArray(),
    doctorCol.countDocuments({}),
    applyDoctorCollection.countDocuments({ status: "pending" }),
    applyClinicCollection.countDocuments({ status: "pending" }),
  ]);

  const totalRevenue = paymentFacet[0]?.totalRevenue[0]?.total ?? 0;
  const monthlyPayments = paymentFacet[0]?.monthlyRevenue ?? [];
  const recentTransactions = paymentFacet[0]?.recentTransactions ?? [];

  const activeAppointments = bookingFacet[0]?.activeAppointments[0]?.count ?? 0;
  const appointmentsToday = bookingFacet[0]?.appointmentsToday[0]?.count ?? 0;
  const topSpecialties = bookingFacet[0]?.topSpecialties ?? [];

  const totalUsers = userFacet[0]?.totalUsers ?? 0;
  const newUsersCount = userFacet[0]?.newUsersCount ?? 0;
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
  return trainDatabase
    .collection("user")
    .aggregate([
      { $sort: { createdAt: -1 } },
      {
        $project: {
          _id: 0,
          id: { $toString: "$_id" },
          name: { $ifNull: ["$name", "Unnamed User"] },
          email: { $ifNull: ["$email", ""] },
          phone: { $ifNull: ["$phone", "N/A"] },
          role: {
            $cond: [
              { $in: ["$role", ["admin", "doctor"]] },
              "$role",
              "patient",
            ],
          },
          accountStatus: {
            $cond: [
              { $eq: ["$accountStatus", "suspended"] },
              "suspended",
              "active",
            ],
          },
          joinedAt: {
            $dateToString: {
              format: "%Y-%m-%dT%H:%M:%S.%LZ",
              date: { $ifNull: ["$createdAt", "$$NOW"] },
            },
          },
        },
      },
    ])
    .toArray();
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

export async function updateUserRole(userId: string, role: string) {
  if (!ObjectId.isValid(userId)) {
    throw new ServiceError(400, "Invalid user ID.");
  }
  if (role !== "patient" && role !== "doctor" && role !== "admin") {
    throw new ServiceError(400, "Invalid user role.");
  }

  const result = await trainDatabase.collection("user").findOneAndUpdate(
    { _id: new ObjectId(userId) },
    { $set: { role, updatedAt: new Date() } },
    { returnDocument: "after" }
  );

  if (!result) {
    throw new ServiceError(404, "User not found.");
  }

  return {
    id: result._id.toString(),
    role: result.role,
  };
}

export async function getAdminTransactions() {
  return trainDatabase
    .collection("payment")
    .aggregate([
      { $sort: { paidAt: -1, createdAt: -1 } },
      {
        $lookup: {
          from: "booking",
          localField: "bookingReference",
          foreignField: "bookingReference",
          as: "bookingInfo",
        },
      },
      {
        $unwind: {
          path: "$bookingInfo",
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $project: {
          _id: 0,
          id: { $toString: "$_id" },
          transactionId: {
            $ifNull: ["$bookingReference", { $toString: "$_id" }],
          },
          bookingReference: { $ifNull: ["$bookingReference", ""] },
          patient: {
            name: { $ifNull: ["$patientName", "Patient"] },
            email: { $ifNull: ["$patientEmail", ""] },
          },
          appointment: {
            doctorName: { $ifNull: ["$doctorName", "Doctor"] },
            specialty: { $ifNull: ["$bookingInfo.specialty", "General"] },
            date: {
              $dateToString: {
                format: "%Y-%m-%d",
                date: { $ifNull: ["$paidAt", "$createdAt"] },
              },
            },
          },
          amount: { $ifNull: ["$amount", 0] },
          currency: { $ifNull: ["$currency", "BDT"] },
          method: {
            $cond: [
              { $eq: ["$paymentMethod", "sslcommerz"] },
              "SSLCommerz",
              "Stripe",
            ],
          },
          paymentMethod: {
            $cond: [
              { $eq: ["$paymentMethod", "sslcommerz"] },
              "SSLCommerz",
              "Stripe",
            ],
          },
          status: {
            $cond: [
              { $eq: ["$paymentStatus", "paid"] },
              "Completed",
              "Pending",
            ],
          },
          paymentStatus: {
            $cond: [
              { $eq: ["$paymentStatus", "paid"] },
              "Completed",
              "Pending",
            ],
          },
          date: {
            $dateToString: {
              format: "%Y-%m-%dT%H:%M:%S.%LZ",
              date: { $ifNull: ["$paidAt", "$createdAt"] },
            },
          },
          transactionDate: {
            $dateToString: {
              format: "%Y-%m-%d",
              date: { $ifNull: ["$paidAt", "$createdAt"] },
            },
          },
        },
      },
    ])
    .toArray();
}
