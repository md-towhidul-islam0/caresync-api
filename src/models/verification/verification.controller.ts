import type { Response } from "express";
import type { AuthenticatedRequest } from "../../middleware/auth.middleware.js";
import {
  getDoctorVerificationState,
  ServiceError,
  submitClinicVerification,
  submitDoctorVerification,
} from "./verification.service.js";

async function submitDoctor(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    const userId = req.user?.id ?? String(req.body?.userId ?? "");
    const data = await submitDoctorVerification(
      userId,
      (req.body ?? {}) as Record<string, unknown>
    );
    res.status(201).json({
      success: true,
      message: "Doctor verification application submitted.",
      data,
    });
  } catch (err) {
    if (err instanceof ServiceError) {
      res.status(err.statusCode).json({ success: false, message: err.message });
      return;
    }
    res.status(500).json({
      success: false,
      message: "Failed to submit doctor verification application.",
    });
  }
}

async function submitClinic(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    const userId = req.user?.id ?? String(req.body?.userId ?? "");
    const data = await submitClinicVerification(
      userId,
      (req.body ?? {}) as Record<string, unknown>
    );
    res.status(201).json({
      success: true,
      message: "Clinic verification application submitted.",
      data,
    });
  } catch (err) {
    if (err instanceof ServiceError) {
      res.status(err.statusCode).json({ success: false, message: err.message });
      return;
    }
    res.status(500).json({
      success: false,
      message: "Failed to submit clinic verification application.",
    });
  }
}

async function getStatus(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    const userId = req.user?.id ?? String(req.query?.userId ?? "");
    const state = await getDoctorVerificationState(userId);
    res.json({ success: true, data: state });
  } catch {
    res.status(500).json({
      success: false,
      message: "Failed to load verification status.",
    });
  }
}

export default {
  submitDoctor,
  submitClinic,
  getStatus,
};
