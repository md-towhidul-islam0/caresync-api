import express from 'express'
import getallcontrollerdoctor from './doctor.controller.js'
const doctorroute=express.Router({});
doctorroute.get('/',getallcontrollerdoctor.getAlldoctor);
doctorroute.get('/profile',getallcontrollerdoctor.getDoctorProfile);
doctorroute.patch('/profile',getallcontrollerdoctor.updateDoctorProfile);

export default doctorroute