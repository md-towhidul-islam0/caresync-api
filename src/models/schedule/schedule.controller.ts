import { Request, Response } from "express";
import scheduleService from "./schedule.service";

const createSchedule = async (req: Request, res: Response) => {
  try {
    const response = await scheduleService.createSchedule(req.body);
    res.status(201).json({ success: true, data: response });
  } catch (err) {
    res.status(500).json({ success: false, message: "Failed to create schedule" });
  }
};

const getSchedule= async (req:Request,res:Response)=>{
  const response=await scheduleService.getSchedule();
  res.send(response)
}

export default { createSchedule,getSchedule };
