

import 'dotenv/config';
import { connectToMongoDB } from "./src/config/db.ts";
import app from './src/app.ts';


app.listen(process.env.PORT, async () => {
  await connectToMongoDB();
  console.log(`Server is running on port ${process.env.PORT}`);
});
