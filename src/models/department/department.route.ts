import { Router } from "express";
import {
  getDepartments,
  getDepartmentBySlug,
} from "./department.controller";

const departmentRoute = Router();

departmentRoute.get("/", getDepartments);
departmentRoute.get("/:slug", getDepartmentBySlug);

export default departmentRoute;
