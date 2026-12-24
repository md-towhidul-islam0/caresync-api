import type { Response } from "express";
import type { AuthenticatedRequest } from "../../middleware/auth.middleware";
import { ServiceError } from "../verification/verification.service";
import { getAllVerifications, reviewVerification } from "./admin.service";

async function getVerifications(_req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    const data = await getAllVerifications();
    res.json({ success: true, data });
  } catch {
    res.status(500).json({
      success: false,
      message: "Failed to load verification applications.",
    });
  }
}

async function patchVerification(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    const reviewerId =
      req.user?.id ?? String(req.body?.adminId ?? req.body?.userId ?? "admin");
    const result = await reviewVerification(
      reviewerId,
      (req.body ?? {}) as Record<string, unknown>
    );
    res.status(result.statusCode).json(result.body);
  } catch (err) {
    if (err instanceof ServiceError) {
      res.status(err.statusCode).json({ success: false, message: err.message });
      return;
    }
    res.status(500).json({
      success: false,
      message: "Failed to process verification decision.",
    });
  }
}

export default {
  getVerifications,
  patchVerification,
};
