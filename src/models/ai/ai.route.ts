import { Router } from "express";
import { chatWithAi } from "./ai.controller";

const aiRoute = Router();

aiRoute.post("/chat", chatWithAi);

export default aiRoute;
