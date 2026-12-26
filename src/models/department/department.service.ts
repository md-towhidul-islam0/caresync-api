import { trainDatabase } from "../../config/db.js";
import { departmentCollection } from "./department.model.js";

export interface DepartmentWithCount {
  id: string;
  slug: string;
  name: string;
  description: string;
  icon: string;
  doctorCount: number;
}

export async function getAllDepartmentsFromDB(): Promise<
  DepartmentWithCount[]
> {
  let departments = await departmentCollection.find({}).sort({ name: 1 }).toArray();

  // Fallback to specialties collection if departments collection is empty
  if (departments.length === 0) {
    const specialties = await trainDatabase
      .collection("specialties")
      .find({})
      .sort({ name: 1 })
      .toArray();
    departments = specialties.map((s) => ({
      _id: s._id,
      slug: (s.slug as string) || "",
      name: (s.name as string) || "",
      description: (s.description as string) || "",
      icon: (s.icon as string) || "stethoscope",
    }));
  }

  const doctors = await trainDatabase
    .collection("doctor")
    .find({ verificationStatus: "approved", isSuspended: { $ne: true } })
    .project({ specialtySlug: 1, specialty: 1, department: 1 })
    .toArray();

  return departments.map((dept) => {
    const slugLower = dept.slug.toLowerCase();
    const nameLower = dept.name.toLowerCase();
    const doctorCount = doctors.filter((doc) => {
      const spec = (
        (doc.specialtySlug as string) ||
        (doc.specialty as string) ||
        (doc.department as string) ||
        ""
      ).toLowerCase();
      return spec === slugLower || spec === nameLower;
    }).length;

    return {
      id: dept._id ? dept._id.toString() : dept.slug,
      slug: dept.slug,
      name: dept.name,
      description: dept.description,
      icon: dept.icon || "stethoscope",
      doctorCount,
    };
  });
}

export async function getDepartmentBySlugFromDB(slug: string) {
  const all = await getAllDepartmentsFromDB();
  const department = all.find(
    (d) => d.slug.toLowerCase() === slug.toLowerCase()
  );
  if (!department) return null;

  const doctors = await trainDatabase
    .collection("doctor")
    .find({
      verificationStatus: "approved",
      isSuspended: { $ne: true },
      $or: [
        { specialtySlug: { $regex: new RegExp(`^${department.slug}$`, "i") } },
        { specialty: { $regex: new RegExp(`^${department.slug}$`, "i") } },
        { specialty: { $regex: new RegExp(`^${department.name}$`, "i") } },
        { department: { $regex: new RegExp(`^${department.name}$`, "i") } },
      ],
    })
    .project({
      name: 1,
      email: 1,
      image: 1,
      specialty: 1,
      experience: 1,
      consultationFee: 1,
    })
    .toArray();

  return {
    department,
    doctors: doctors.map((d) => ({
      id: d._id.toString(),
      name: d.name as string,
      email: d.email as string,
      image: (d.image as string) || null,
      specialty: (d.specialty as string) || department.name,
      experience: (d.experience as string | number) || null,
      consultationFee: (d.consultationFee as number) || null,
    })),
  };
}
