import dns from 'node:dns';
import mongoose from 'mongoose';

export async function connectDb() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error('MONGODB_URI is missing. Add it to backend/.env');
  }

  mongoose.set('strictQuery', true);
  try {
    await mongoose.connect(uri);
  } catch (error) {
    // Some local Windows/ISP DNS servers refuse SRV lookups needed by mongodb+srv://
    if (
      uri.startsWith('mongodb+srv://') &&
      /querySrv\s+(ECONNREFUSED|ETIMEOUT|ESERVFAIL|ENOTFOUND)/i.test(error.message)
    ) {
      dns.setServers(['1.1.1.1', '8.8.8.8']);
      await mongoose.connect(uri);
    } else {
      throw error;
    }
  }
  console.log('MongoDB connected');
}
