import express from "express";
import adminController from "./admin.controller.js";

const adminRoute = express.Router();

adminRoute.get("/verifications", adminController.getVerifications);
adminRoute.patch("/verifications", adminController.patchVerification);
adminRoute.get("/overview", adminController.getOverview);
adminRoute.get("/users", adminController.getUsers);
adminRoute.patch("/users/:id/status", adminController.patchUserStatus);
adminRoute.patch("/users/:id/role", adminController.patchUserRole);
adminRoute.get("/transactions", adminController.getTransactions);

export default adminRoute;
