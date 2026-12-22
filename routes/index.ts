import { Router } from "express";
import doctorroute from "../src/models/doctor/doctor.route";

const router=Router();

router.use('/doctor',doctorroute)
export default router