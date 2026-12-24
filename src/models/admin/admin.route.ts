import express from "express";
import adminController from "./admin.controller";

const adminRoute = express.Router();

adminRoute.get("/verifications", adminController.getVerifications);
adminRoute.patch("/verifications", adminController.patchVerification);

export default adminRoute;
