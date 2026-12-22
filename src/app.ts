import 'dotenv/config';
import cors from 'cors';
import express, { type Express, type Request, type Response } from 'express';
import router from '../routes';




const app: Express = express();

app.use(
  cors({
    origin: process.env.FRONTEND_URL,
    credentials: true,
  }),
);
app.use(express.json());

// app.use('/available', availablerouter);
// app.use('/trains', trainsRouter);

app.use('/api/v1',router);


app.get('/', (req: Request, res: Response) => {
  res.send('Hello World!');
});

export default app;