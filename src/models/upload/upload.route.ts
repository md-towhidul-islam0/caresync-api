import { Router } from "express";
import { uploadImageToImgbb } from "./upload.controller.js";

const uploadRoute = Router();

uploadRoute.post("/image", uploadImageToImgbb);

export default uploadRoute;
