import express from 'express'
import getallcontrollerdoctor from './doctor.controller.ts'
const doctorroute=express.Router({});
doctorroute.get('/',getallcontrollerdoctor.getAlldoctor);

export default doctorroute