import express from "express";
import { requireAuth, requireRole } from "../../middleware/auth.middleware";
import verificationController from "./verification.controller";

const verificationRoute = express.Router();

const requireDoctor = [
  requireAuth,
  requireRole("doctor", "Only doctor-role accounts can submit verification."),
];

verificationRoute.post("/doctor", ...requireDoctor, verificationController.submitDoctor);
verificationRoute.post("/clinic", ...requireDoctor, verificationController.submitClinic);
verificationRoute.get("/status", requireAuth, requireRole("doctor"), verificationController.getStatus);

export default verificationRoute;
