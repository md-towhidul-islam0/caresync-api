import 'dotenv/config';
import cors from 'cors';
import express, { type Express, type Request, type Response } from 'express';
import router from '../routes/index.js';
import uploadRouter from "./models/upload/upload.route.js"



const app: Express = express();

app.use(
  cors({
    origin: process.env.FRONTEND_URL,
    credentials: true,
  }),
);
app.use(express.json({ limit: '10mb' }));

// app.use('/available', availablerouter);
// app.use('/trains', trainsRouter);

app.use('/api/v1',router);


app.use("/api/upload", uploadRouter);


app.get('/', (req: Request, res: Response) => {
  res.send('Hello World!');
});

export default app;