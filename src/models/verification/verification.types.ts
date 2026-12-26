import type { ObjectId } from "mongodb";

export type ApplicationStatus = "pending" | "approved" | "rejected";

export interface VerificationDocument {
  title: string;
  type: "license" | "certificate" | "id" | "registration";
  url: string;
}

export interface AdminReviewInfo {
  reviewedBy?: string;
  reviewedAt?: Date;
  reviewNote?: string;
}

export interface ApplyDoctorDocument extends AdminReviewInfo {
  _id?: ObjectId;
  userId: string;
  name: string;
  email: string;
  phone: string;
  specialtySlug: string;
  specialtyName: string;
  qualifications: string;
  licenseNumber: string;
  experienceYears: number;
  consultationFee: number;
  workplace: string;
  workingArea: string;
  bio?: string;
  image?: string | null;
  documents: VerificationDocument[];
  status: ApplicationStatus;
  submittedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface ApplyClinicDocument extends AdminReviewInfo {
  _id?: ObjectId;
  userId: string;
  clinicName: string;
  ownerName: string;
  email: string;
  phone: string;
  registrationNumber: string;
  tradeLicenseNumber: string;
  address: string;
  city: string;
  district: string;
  area: string;
  division: string;
  services: string[];
  description?: string;
  logoUrl?: string | null;
  documents: VerificationDocument[];
  status: ApplicationStatus;
  submittedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface DoctorProfileDocument {
  _id?: ObjectId;
  userId: string;
  applicationId?: ObjectId;
  name: string;
  email: string;
  phone: string;
  specialtySlug: string;
  specialtyName: string;
  qualifications: string;
  licenseNumber: string;
  experienceYears: number;
  consultationFee: number;
  workplace: string;
  workingArea: string;
  bio: string;
  image: string | null;
  verificationStatus: "approved";
  isSpecialistVerified: boolean;
  isSuspended: boolean;
  searchCount: number;
  approvedAt: Date;
  approvedBy: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface ClinicProfileDocument {
  _id?: ObjectId;
  userId: string;
  applicationId?: ObjectId;
  clinicName: string;
  ownerName: string;
  email: string;
  phone: string;
  registrationNumber: string;
  tradeLicenseNumber: string;
  address: string;
  city: string;
  district: string;
  area: string;
  division: string;
  services: string[];
  description: string;
  logoUrl: string | null;
  verificationStatus: "approved";
  isSuspended: boolean;
  approvedAt: Date;
  approvedBy: string;
  createdAt: Date;
  updatedAt: Date;
}
