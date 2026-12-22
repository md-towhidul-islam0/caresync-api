
import { alldoctordata } from "./doctor.model";

const alldoctor = async () => {
    const doctors = await alldoctordata.find().toArray();
    return doctors;
};

export default {alldoctor};
