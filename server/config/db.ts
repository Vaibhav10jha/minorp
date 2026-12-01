import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { env } from './env';

let mongoServer: MongoMemoryServer | null = null;
let isReplSet = false;

export function isReplicaSetConnected(): boolean {
  return isReplSet;
}

export async function connectDatabase(): Promise<void> {
  if (mongoose.connection.readyState === 1) {
    return;
  }

  const candidateUri = (env.MONGODB_URI || '').trim().replace(/^(['"])(.*)\1$/, '$2').trim();
  const hasValidMongoScheme = /^mongodb(\+srv)?:\/\//i.test(candidateUri);
  let uri = hasValidMongoScheme ? candidateUri : '';

  if (candidateUri && !hasValidMongoScheme) {
    console.warn(
      '[MaterialX DB] MONGODB_URI does not start with "mongodb://" or "mongodb+srv://". Falling back to embedded MongoDB.'
    );
  }

  if (!uri) {
    try {
      const dbPath = path.resolve(process.cwd(), '.data', 'mongo');
      fs.mkdirSync(dbPath, { recursive: true });

      // Remove stale lock if previous process crashed ungracefully
      const lockFile = path.join(dbPath, 'mongod.lock');
      if (fs.existsSync(lockFile)) {
        try {
          const content = fs.readFileSync(lockFile, 'utf8').trim();
          if (!content) {
            fs.unlinkSync(lockFile);
          }
        } catch {
          // Ignore
        }
      }

      mongoServer = await MongoMemoryServer.create({
        instance: {
          dbName: 'materialx',
          dbPath,
          storageEngine: 'wiredTiger',
        },
      });
    } catch {
      // Fallback to ephemeral in-memory if wiredTiger path lock or filesystem permissions conflict
      mongoServer = await MongoMemoryServer.create({
        instance: {
          dbName: 'materialx',
        },
      });
    }

    uri = mongoServer.getUri('materialx');
  } else {
    isReplSet = uri.includes('replicaSet=') || uri.startsWith('mongodb+srv://');
  }

  await mongoose.connect(uri, {
    autoIndex: true,
  });

  // Check if connected topology supports multi-doc transactions
  try {
    const admin = mongoose.connection.db?.admin();
    if (admin) {
      const status = await admin.command({ hello: 1 });
      if (status?.setName) {
        isReplSet = true;
      }
    }
  } catch {
    // Non-fatal
  }

  console.log(
    `[MaterialX DB] Connected to MongoDB (${hasValidMongoScheme ? 'External URI' : 'Embedded Persistent MongoDB'})`
  );
}

export async function disconnectDatabase(): Promise<void> {
  await mongoose.disconnect();
  if (mongoServer) {
    await mongoServer.stop();
    mongoServer = null;
  }
}
