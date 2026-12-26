import { trainDatabase } from "../../config/db.js";
import type {
  ApplyClinicDocument,
  ApplyDoctorDocument,
  ClinicProfileDocument,
  DoctorProfileDocument,
} from "./verification.types.js";

export const applyDoctorCollection =
  trainDatabase.collection<ApplyDoctorDocument>("applydoctor");

export const applyClinicCollection =
  trainDatabase.collection<ApplyClinicDocument>("applyclinic");

export const doctorProfileCollection =
  trainDatabase.collection<DoctorProfileDocument>("doctor");

export const clinicProfileCollection =
  trainDatabase.collection<ClinicProfileDocument>("clinic");

/**
 * Ensures indexes for verification collections:
 * - Prevents duplicate pending applications per user for each type.
 * - Ensures one approved doctor profile per user.
 * - Indexes common query fields (userId, status, submittedAt).
 */
export async function ensureVerificationIndexes(): Promise<void> {
  await Promise.all([
    applyDoctorCollection.createIndex(
      { userId: 1 },
      {
        unique: true,
        partialFilterExpression: { status: "pending" },
        name: "unique_pending_applydoctor_per_user",
      }
    ),
    applyDoctorCollection.createIndex({ status: 1, submittedAt: -1 }),

    applyClinicCollection.createIndex(
      { userId: 1 },
      {
        unique: true,
        partialFilterExpression: { status: "pending" },
        name: "unique_pending_applyclinic_per_user",
      }
    ),
    applyClinicCollection.createIndex({ status: 1, submittedAt: -1 }),

    doctorProfileCollection.createIndex(
      { userId: 1 },
      { unique: true, name: "unique_doctor_profile_per_user" }
    ),

    clinicProfileCollection.createIndex({ userId: 1 }),
  ]);
}
