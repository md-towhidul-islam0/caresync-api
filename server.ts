

import 'dotenv/config';
import { connectToMongoDB } from "./src/config/db.js";
import app from './src/app.js';


const port = process.env.PORT ?? 3000;

app.listen(port, async () => {
  await connectToMongoDB();
  console.log(`Server is running on port ${port}`);
});
