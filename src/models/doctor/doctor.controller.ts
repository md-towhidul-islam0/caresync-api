import { Request, Response } from "express";
import { ObjectId } from "mongodb";
import { trainDatabase } from "../../config/db.js";
import alldoctorservce from "./doctor.service.js"


const getAlldoctor=async (req:Request,res:Response)=>{
    try {
        const response=await alldoctorservce.alldoctor();
        res.json({ success: true, data: response });
    } catch (err) {
        res.status(500).json({ success: false, message: "Failed to fetch doctors" });
    }
}
const getDoctorProfile = async (req: Request, res: Response) => {
  try {
    const userId = String(req.query.userId ?? "").trim();
    if (!userId) {
      res.status(400).json({ success: false, message: "userId is required." });
      return;
    }

    const userFilter = ObjectId.isValid(userId)
      ? { _id: new ObjectId(userId) }
      : { id: userId };

    const [user, doctor] = await Promise.all([
      trainDatabase.collection("user").findOne(userFilter),
      trainDatabase.collection("doctor").findOne({ userId }),
    ]);

    res.json({
      success: true,
      data: {
        user: user
          ? {
              id: user._id.toString(),
              name: user.name ?? "",
              email: user.email ?? "",
              phone: user.phone ?? "",
              image: user.image ?? "",
            }
          : null,
        doctor: doctor
          ? {
              id: doctor._id.toString(),
              name: doctor.name ?? doctor.name ?? "",
              specialtyName: doctor.specialtyName ?? doctor.specialty ?? "",
              qualifications: doctor.qualifications ?? "",
              experienceYears: doctor.experienceYears ?? 0,
              consultationFee: doctor.consultationFee ?? 0,
              workplace: doctor.workplace ?? "",
              workingArea: doctor.workingArea ?? "",
              bio: doctor.bio ?? "",
              image: doctor.image ?? "",
            }
          : null,
      },
    });
  } catch {
    res.status(500).json({ success: false, message: "Failed to load profile." });
  }
};

const updateDoctorProfile = async (req: Request, res: Response) => {
  try {
    const userId = String(req.body?.userId ?? "").trim();
    if (!userId) {
      res.status(400).json({ success: false, message: "userId is required." });
      return;
    }

    const userUpdates = req.body?.user ?? {};
    const doctorUpdates = req.body?.doctor ?? {};
    const now = new Date();

    const userFilter = ObjectId.isValid(userId)
      ? { _id: new ObjectId(userId) }
      : { id: userId };

    const userSet: Record<string, unknown> = { updatedAt: now };
    if (typeof userUpdates.name === "string") userSet.name = userUpdates.name.trim();
    if (typeof userUpdates.phone === "string") userSet.phone = userUpdates.phone.trim();
    if (typeof userUpdates.image === "string") userSet.image = userUpdates.image.trim();

    const doctorSet: Record<string, unknown> = { updatedAt: now };
    if (typeof doctorUpdates.name === "string") doctorSet.name = doctorUpdates.name.trim();
    if (typeof doctorUpdates.specialtyName === "string") {
      const specialtyName = doctorUpdates.specialtyName.trim();
      doctorSet.specialtyName = specialtyName;
      doctorSet.specialtySlug = specialtyName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
    }
    if (typeof doctorUpdates.qualifications === "string") doctorSet.qualifications = doctorUpdates.qualifications.trim();
    if (doctorUpdates.experienceYears !== undefined) doctorSet.experienceYears = Number(doctorUpdates.experienceYears);
    if (doctorUpdates.consultationFee !== undefined) doctorSet.consultationFee = Number(doctorUpdates.consultationFee);
    if (typeof doctorUpdates.workplace === "string") doctorSet.workplace = doctorUpdates.workplace.trim();
    if (typeof doctorUpdates.workingArea === "string") doctorSet.workingArea = doctorUpdates.workingArea.trim();
    if (typeof doctorUpdates.bio === "string") doctorSet.bio = doctorUpdates.bio.trim();
    if (typeof userUpdates.image === "string" && userUpdates.image.trim()) {
      doctorSet.image = userUpdates.image.trim();
    }

    await Promise.all([
      trainDatabase.collection("user").updateOne(userFilter, { $set: userSet }),
      trainDatabase.collection("doctor").updateOne({ userId }, { $set: doctorSet }),
    ]);

    res.json({ success: true, message: "Profile updated successfully." });
  } catch {
    res.status(500).json({ success: false, message: "Failed to update profile." });
  }
};

export default { getAlldoctor, getDoctorProfile, updateDoctorProfile };