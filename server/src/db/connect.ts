import mongoose from "mongoose";

export async function connectDb(uri: string, dbName: string): Promise<void> {
  // dbName picks the database inside the cluster, whatever the URI says.
  // Fail after 10 s instead of waiting forever when MongoDB cannot be reached.
  await mongoose.connect(uri, { dbName, serverSelectionTimeoutMS: 10000 });
}

export async function disconnectDb(): Promise<void> {
  await mongoose.disconnect();
}

// readyState 1 means "connected" (0 disconnected, 2 connecting, 3 disconnecting).
export function isDbConnected(): boolean {
  return mongoose.connection.readyState === 1;
}
