import express from "express";
import verificationController from "./verification.controller.js";

const verificationRoute = express.Router();

verificationRoute.post("/doctor", verificationController.submitDoctor);
verificationRoute.post("/clinic", verificationController.submitClinic);
verificationRoute.get("/status", verificationController.getStatus);

export default verificationRoute;
