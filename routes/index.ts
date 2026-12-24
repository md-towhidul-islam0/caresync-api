import { Router } from "express";
import doctorroute from "../src/models/doctor/doctor.route";
import verificationRoute from "../src/models/verification/verification.route";
import adminRoute from "../src/models/admin/admin.route";
import scheduleRoute from "../src/models/schedule/schedule.route";
import bookingRoute from "../src/models/booking/booking.route";

const router = Router();

router.use('/doctor', doctorroute);
router.use('/verification', verificationRoute);
router.use('/admin', adminRoute);
router.use('/schedule', scheduleRoute);
router.use('/booking', bookingRoute);

export default router;