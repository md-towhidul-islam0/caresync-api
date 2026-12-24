import express from "express";
import scheduleController from "./schedule.controller.ts";

const scheduleRoute = express.Router({});
scheduleRoute.post("/", scheduleController.createSchedule);
scheduleRoute.get('/getschedule', scheduleController.getSchedule);
scheduleRoute.patch("/:id", scheduleController.updateSchedule);
scheduleRoute.delete("/:id", scheduleController.deleteSchedule);

export default scheduleRoute;
