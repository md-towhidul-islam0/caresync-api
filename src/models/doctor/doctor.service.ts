
import { alldoctordata } from "./doctor.model.js";

const alldoctor = async () => {
    const doctors = await alldoctordata.find().toArray();
    return doctors;
};

export default {alldoctor};
