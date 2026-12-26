import { Request, Response } from "express";
import scheduleService from "./schedule.service.js";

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

const updateSchedule = async (req: Request, res: Response) => {
  try {
    const response = await scheduleService.updateSchedule(req.params.id as string, req.body);
    res.status(200).json({ success: true, data: response });
  } catch (err) {
    res.status(500).json({ success: false, message: "Failed to update schedule" });
  }
};

const deleteSchedule = async (req: Request, res: Response) => {
  try {
    const response = await scheduleService.deleteSchedule(req.params.id as string);
    res.status(200).json({ success: true, data: response });
  } catch (err) {
    res.status(500).json({ success: false, message: "Failed to delete schedule" });
  }
};

export default { createSchedule, getSchedule, updateSchedule, deleteSchedule };
