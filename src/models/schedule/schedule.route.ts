import express from "express";
import scheduleController from "./schedule.controller.ts";

const scheduleRoute = express.Router({});
scheduleRoute.post("/", scheduleController.createSchedule);
scheduleRoute.get('/getschedule', scheduleController.getSchedule)

export default scheduleRoute;
