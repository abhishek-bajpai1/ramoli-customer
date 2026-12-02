import mongoose from "mongoose";

let connected = false;
let attempted = false;

export function isMongoConfigured(): boolean {
  const uri = process.env.MONGODB_URI?.trim() ?? "";
  if (!uri) return false;
  if (uri.includes("<YOUR_CLUSTER_HOST>") || uri.includes("<cluster-host>")) {
    return false;
  }
  return true;
}

export async function connectMongo(): Promise<typeof mongoose | null> {
  if (!isMongoConfigured()) {
    if (!attempted) {
      attempted = true;
      console.warn(
        "[Ramoli Backend] MONGODB_URI cluster host not configured yet — running with local dev JSON store (.ramoli-dev-db.json). Update backend/.env with your Atlas cluster host to use MongoDB."
      );
    }
    return null;
  }

  if (connected && mongoose.connection.readyState === 1) {
    return mongoose;
  }

  try {
    attempted = true;
    await mongoose.connect(process.env.MONGODB_URI!.trim(), {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 5000,
    });
    connected = true;
    console.log("[Ramoli Backend] Connected to MongoDB successfully.");
    return mongoose;
  } catch (err) {
    console.error(
      "[Ramoli Backend] MongoDB connection failed; falling back to local dev store.",
      (err as Error).message
    );
    return null;
  }
}
