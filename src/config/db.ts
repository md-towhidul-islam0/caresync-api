import { MongoClient } from 'mongodb';
import 'dotenv/config';


const mongoUri = process.env.MONGODB_URI?.trim();

if (!mongoUri) {
  throw new Error('MONGODB_URI environment variable is required');
}

const client = new MongoClient(mongoUri);

export async function connectToMongoDB() {
  try {
    await client.connect();
    console.log("You successfully connected to MongoDB!");
    const { ensureVerificationIndexes } = await import(
      "../models/verification/verification.model.js"
    );
    await ensureVerificationIndexes();
    const { ensureBookingIndexes } = await import(
      "../models/booking/booking.model.js"
    );
    await ensureBookingIndexes();
    const { ensurePaymentIndexes } = await import(
      "../models/payment/payment.model.js"
    );
    await ensurePaymentIndexes();
    return client;
  } catch (err) {
    console.dir(err);
  }
}


// const connectedClient = await connectToMongoDB();
export const mongoClient = client;
export const trainDatabase = client.db('HealthHelp');
