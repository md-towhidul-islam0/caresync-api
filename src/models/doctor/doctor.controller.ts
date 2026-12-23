import { Request, Response } from "express";
import alldoctorservce from "./doctor.service"


const getAlldoctor=async (req:Request,res:Response)=>{
    try {
        const response=await alldoctorservce.alldoctor();
        res.json({ success: true, data: response });
    } catch (err) {
        res.status(500).json({ success: false, message: "Failed to fetch doctors" });
    }
}
export default {getAlldoctor};