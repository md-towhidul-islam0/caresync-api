import { ObjectId } from "mongodb";
import { trainDatabase } from "../../config/db.js";

export interface DepartmentDocument {
  _id?: ObjectId;
  slug: string;
  name: string;
  description: string;
  icon: string;
  createdAt?: Date;
}

export const departmentCollection =
  trainDatabase.collection<DepartmentDocument>("departments");
