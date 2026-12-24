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
