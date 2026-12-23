import {
  applyClinicCollection,
  applyDoctorCollection,
  clinicProfileCollection,
  doctorProfileCollection,
} from "./verification.model";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^[+]?[\d\s\-()]{8,20}$/;

export class ServiceError extends Error {
  statusCode: number;
  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

export async function submitDoctorVerification(
  userId: string,
  body: Record<string, unknown>
) {
  const fullName = String(body.fullName ?? "").trim();
  const email = String(body.email ?? "").trim();
  const phone = String(body.phone ?? "").trim();
  const qualifications = String(body.qualifications ?? "").trim();
  const specialization = String(body.specialization ?? "").trim();
  const licenseNumber = String(body.licenseNumber ?? "").trim();
  const experienceYears = Number(body.experienceYears);
  const consultationFee = Number(body.consultationFee);
  const workplace = String(body.workplace ?? "").trim();
  const workingArea = String(body.workingArea ?? "").trim();
  const bio = String(body.additionalInfo ?? "").trim();
  const image = body.image ? String(body.image) : null;
  const documents = Array.isArray(body.documents) ? body.documents : [];

  if (
    !fullName ||
    !EMAIL_REGEX.test(email) ||
    !PHONE_REGEX.test(phone) ||
    !qualifications ||
    !specialization ||
    !licenseNumber ||
    Number.isNaN(experienceYears) ||
    experienceYears < 0 ||
    Number.isNaN(consultationFee) ||
    consultationFee <= 0 ||
    !workplace ||
    !workingArea ||
    documents.length === 0
  ) {
    throw new ServiceError(
      400,
      "Please complete all required fields and upload at least one document."
    );
  }

  const existingPending = await applyDoctorCollection.findOne(
    { userId, status: "pending" },
    { projection: { _id: 1 } }
  );

  if (existingPending) {
    throw new ServiceError(
      409,
      "You already have a pending doctor verification application."
    );
  }

  const now = new Date();
  const specialtySlug = specialization
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

  const result = await applyDoctorCollection.insertOne({
    userId,
    fullName,
    email,
    phone,
    specialtySlug,
    specialtyName: specialization,
    qualifications,
    licenseNumber,
    experienceYears,
    consultationFee,
    workplace,
    workingArea,
    bio,
    image,
    documents: documents.map((doc: Record<string, unknown>) => ({
      title: String(doc.title ?? "Document"),
      type: "license",
      url: String(doc.url ?? ""),
    })),
    status: "pending",
    submittedAt: now,
    createdAt: now,
    updatedAt: now,
  });

  return { id: result.insertedId.toString() };
}

export async function submitClinicVerification(
  userId: string,
  body: Record<string, unknown>
) {
  const clinicName = String(body.clinicName ?? "").trim();
  const ownerName = String(body.authorizedPerson ?? "").trim();
  const email = String(body.email ?? "").trim();
  const phone = String(body.phone ?? "").trim();
  const address = String(body.address ?? "").trim();
  const division = String(body.division ?? "").trim();
  const district = String(body.district ?? "").trim();
  const area = String(body.area ?? "").trim();
  const departmentsRaw = String(body.departments ?? "").trim();
  const tradeLicenseNumber = String(body.tradeLicenseNumber ?? "").trim();
  const registrationNumber = String(body.registrationNumber ?? "").trim();
  const description = String(body.additionalInfo ?? "").trim();
  const logoUrl = body.logoUrl ? String(body.logoUrl) : null;
  const documents = Array.isArray(body.documents) ? body.documents : [];

  if (
    !clinicName ||
    !ownerName ||
    !EMAIL_REGEX.test(email) ||
    !PHONE_REGEX.test(phone) ||
    !address ||
    !division ||
    !district ||
    !area ||
    !departmentsRaw ||
    !tradeLicenseNumber ||
    !registrationNumber ||
    documents.length === 0
  ) {
    throw new ServiceError(
      400,
      "Please complete all required fields and upload registration documents."
    );
  }

  const existingPending = await applyClinicCollection.findOne(
    { userId, status: "pending" },
    { projection: { _id: 1 } }
  );

  if (existingPending) {
    throw new ServiceError(
      409,
      "You already have a pending clinic verification application."
    );
  }

  const now = new Date();
  const services = departmentsRaw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const result = await applyClinicCollection.insertOne({
    userId,
    clinicName,
    ownerName,
    email,
    phone,
    registrationNumber,
    tradeLicenseNumber,
    address,
    city: district,
    district,
    area,
    division,
    services,
    description,
    logoUrl,
    documents: documents.map((doc: Record<string, unknown>) => ({
      title: String(doc.title ?? "Document"),
      type: "registration",
      url: String(doc.url ?? ""),
    })),
    status: "pending",
    submittedAt: now,
    createdAt: now,
    updatedAt: now,
  });

  return { id: result.insertedId.toString() };
}

export type VerificationBannerState =
  | { kind: "hidden" }
  | { kind: "pending" }
  | { kind: "rejected"; reviewNote?: string }
  | { kind: "unverified" };

export async function getDoctorVerificationState(
  userId: string
): Promise<VerificationBannerState> {
  const [approvedDoctor, approvedClinic] = await Promise.all([
    doctorProfileCollection.findOne({ userId }, { projection: { _id: 1 } }),
    clinicProfileCollection.findOne({ userId }, { projection: { _id: 1 } }),
  ]);

  if (approvedDoctor || approvedClinic) {
    return { kind: "hidden" };
  }

  const [latestDoctorApp, latestClinicApp] = await Promise.all([
    applyDoctorCollection.findOne(
      { userId },
      { sort: { submittedAt: -1 }, projection: { status: 1, reviewNote: 1 } }
    ),
    applyClinicCollection.findOne(
      { userId },
      { sort: { submittedAt: -1 }, projection: { status: 1, reviewNote: 1 } }
    ),
  ]);

  if (
    latestDoctorApp?.status === "pending" ||
    latestClinicApp?.status === "pending"
  ) {
    return { kind: "pending" };
  }

  if (
    latestDoctorApp?.status === "rejected" ||
    latestClinicApp?.status === "rejected"
  ) {
    const reviewNote =
      latestDoctorApp?.status === "rejected"
        ? latestDoctorApp.reviewNote
        : latestClinicApp?.reviewNote;
    return { kind: "rejected", reviewNote };
  }

  return { kind: "unverified" };
}
