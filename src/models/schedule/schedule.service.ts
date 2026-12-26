import { ObjectId } from "mongodb";
import { scheduleCollection } from "./schedule.model.js";

const createSchedule = async (payload: Record<string, unknown>) => {
  const result = await scheduleCollection.insertOne({
    ...payload,
    createdAt: new Date(),
  });
  return result;
};

const getSchedule=async()=>{
  const result=await scheduleCollection.find({}).toArray();
  return result;
}

const updateSchedule = async (id: string, payload: Record<string, unknown>) => {
  const { _id, ...updateData } = payload;
  const result = await scheduleCollection.updateOne(
    { _id: new ObjectId(id) },
    { $set: updateData }
  );
  return result;
};

const deleteSchedule = async (id: string) => {
  const result = await scheduleCollection.deleteOne({ _id: new ObjectId(id) });
  return result;
};

export default { createSchedule, getSchedule, updateSchedule, deleteSchedule };
