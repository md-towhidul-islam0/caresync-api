import { Router } from "express";
import doctorroute from "../src/models/doctor/doctor.route.js";
import verificationRoute from "../src/models/verification/verification.route.js";
import adminRoute from "../src/models/admin/admin.route.js";
import scheduleRoute from "../src/models/schedule/schedule.route.js";
import bookingRoute from "../src/models/booking/booking.route.js";
import paymentRoute from "../src/models/payment/payment.route.js";
import departmentRoute from "../src/models/department/department.route.js";
import aiRoute from "../src/models/ai/ai.route.js";
import uploadRoute from "../src/models/upload/upload.route.js";

const router = Router();

router.use('/doctor', doctorroute);
router.use('/verification', verificationRoute);
router.use('/admin', adminRoute);
router.use('/schedule', scheduleRoute);
router.use('/booking', bookingRoute);
router.use('/payment', paymentRoute);
router.use('/department', departmentRoute);
router.use('/ai', aiRoute);
router.use('/upload', uploadRoute);

export default router;