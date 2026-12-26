import type { Request, Response } from "express";
import {
  getAllDepartmentsFromDB,
  getDepartmentBySlugFromDB,
} from "./department.service.js";

export const getDepartments = async (_req: Request, res: Response) => {
  try {
    const departments = await getAllDepartmentsFromDB();
    res.status(200).json({
      success: true,
      data: departments,
    });
  } catch (error) {
    console.error("Error fetching departments:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch departments",
    });
  }
};

export const getDepartmentBySlug = async (req: Request, res: Response) => {
  try {
    const slug = String(req.params.slug || "");
    const result = await getDepartmentBySlugFromDB(slug);

    if (!result) {
      res.status(404).json({
        success: false,
        message: "Department not found",
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    console.error("Error fetching department:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch department",
    });
  }
};
