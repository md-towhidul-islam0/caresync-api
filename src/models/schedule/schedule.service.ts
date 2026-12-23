import { scheduleCollection } from "./schedule.model";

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

export default { createSchedule,getSchedule };
