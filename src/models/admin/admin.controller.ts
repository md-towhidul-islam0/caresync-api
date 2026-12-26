import type { Response } from "express";
import type { AuthenticatedRequest } from "../../middleware/auth.middleware.js";
import { ServiceError } from "../verification/verification.service.js";
import {
  getAdminOverview,
  getAdminTransactions,
  getAdminUsers,
  getAllVerifications,
  reviewVerification,
  updateUserRole,
  updateUserStatus,
} from "./admin.service.js";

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

async function getOverview(_req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    const data = await getAdminOverview();
    res.json({ success: true, data });
  } catch {
    res.status(500).json({
      success: false,
      message: "Failed to load admin overview.",
    });
  }
}

async function getUsers(_req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    const data = await getAdminUsers();
    res.json({ success: true, data });
  } catch {
    res.status(500).json({
      success: false,
      message: "Failed to load users.",
    });
  }
}

async function patchUserStatus(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    const id = String(req.params.id ?? "").trim();
    const accountStatus = String(req.body?.accountStatus ?? "").trim();
    const data = await updateUserStatus(id, accountStatus);
    res.json({ success: true, data });
  } catch (err) {
    if (err instanceof ServiceError) {
      res.status(err.statusCode).json({ success: false, message: err.message });
      return;
    }
    res.status(500).json({
      success: false,
      message: "Failed to update user status.",
    });
  }
}

async function patchUserRole(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    const id = String(req.params.id ?? "").trim();
    const role = String(req.body?.role ?? "").trim();
    const data = await updateUserRole(id, role);
    res.json({ success: true, data });
  } catch (err) {
    if (err instanceof ServiceError) {
      res.status(err.statusCode).json({ success: false, message: err.message });
      return;
    }
    res.status(500).json({
      success: false,
      message: "Failed to update user role.",
    });
  }
}

async function getTransactions(_req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    const data = await getAdminTransactions();
    res.json({ success: true, data });
  } catch {
    res.status(500).json({
      success: false,
      message: "Failed to load transactions.",
    });
  }
}

export default {
  getVerifications,
  patchVerification,
  getOverview,
  getUsers,
  patchUserStatus,
  patchUserRole,
  getTransactions,
};
