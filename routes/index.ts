import { Router } from "express";
import doctorroute from "../src/models/doctor/doctor.route";
import verificationRoute from "../src/models/verification/verification.route";
import adminRoute from "../src/models/admin/admin.route";
import scheduleRoute from "../src/models/schedule/schedule.route";
import bookingRoute from "../src/models/booking/booking.route";
import paymentRoute from "../src/models/payment/payment.route";
import departmentRoute from "../src/models/department/department.route";
import aiRoute from "../src/models/ai/ai.route";
import uploadRoute from "../src/models/upload/upload.route";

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