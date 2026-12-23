import express from "express";
import { requireAuth, requireRole } from "../../middleware/auth.middleware";
import adminController from "./admin.controller";

const adminRoute = express.Router();

const requireAdmin = [requireAuth, requireRole("admin", "Admin access required.")];

adminRoute.get("/verifications", ...requireAdmin, adminController.getVerifications);
adminRoute.patch("/verifications", ...requireAdmin, adminController.patchVerification);

export default adminRoute;
