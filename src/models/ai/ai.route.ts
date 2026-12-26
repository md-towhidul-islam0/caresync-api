import { Router } from "express";
import { chatWithAi } from "./ai.controller.js";

const aiRoute = Router();

aiRoute.post("/chat", chatWithAi);

export default aiRoute;
