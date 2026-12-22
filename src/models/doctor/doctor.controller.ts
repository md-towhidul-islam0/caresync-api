import { Request, Response } from "express";
import alldoctorservce from "./doctor.service"


const getAlldoctor=async (req:Request,res:Response)=>{
    const response=await alldoctorservce.alldoctor();
    res.send(response);
}
export default {getAlldoctor};