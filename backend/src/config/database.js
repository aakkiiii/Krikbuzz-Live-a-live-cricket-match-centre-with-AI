import mongoose from 'mongoose';

export async function connectDatabase(uri) {
  try {
    await mongoose.connect(uri);
  } catch (cause) {
    const kind = cause?.codeName || cause?.code || cause?.name || 'unknown error';
    console.error(`MongoDB connection failed (${kind}); check MONGODB_URI, Atlas database-user credentials, and network access.`);
    throw new Error('MongoDB connection failed; verify MONGODB_URI and MongoDB Atlas access settings.');
  }
  return mongoose.connection;
}

export async function disconnectDatabase() {
  await mongoose.disconnect();
}
