import express from "express";
import scheduleController from "./schedule.controller.ts";

const scheduleRoute = express.Router({});
scheduleRoute.post("/", scheduleController.createSchedule);

export default scheduleRoute;
