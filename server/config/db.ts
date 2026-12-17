import { execFile } from 'child_process';
import fs from 'fs';
import mongoose from 'mongoose';
import path from 'path';
import { promisify } from 'util';
import type { MongoMemoryServer } from 'mongodb-memory-server';
import { getEnvConfig } from './env.ts';

const execFileAsync = promisify(execFile);

export type DbMode = 'atlas' | 'local_embedded' | 'none';

export interface DbStatus {
  state: 'connected' | 'connecting' | 'not_configured' | 'error';
  mode: DbMode;
  message: string;
}

let lastErrorMessage = '';
let activeMode: DbMode = 'none';
let embeddedServer: MongoMemoryServer | null = null;

async function startEmbeddedMongo(dbPath: string): Promise<MongoMemoryServer> {
  const { MongoMemoryServer: Mms } = await import('mongodb-memory-server');
  return Mms.create({
    instance: {
      dbPath,
      dbName: 'accesspro360',
      storageEngine: 'wiredTiger',
    },
  });
}

async function repairLocalMongoData(dbPath: string): Promise<void> {
  const { MongoBinary } = await import('mongodb-memory-server-core');
  const mongodBin = await MongoBinary.getPath();
  if (!mongodBin) {
    throw new Error('MongoDB binary path unavailable for repair.');
  }
  await execFileAsync(mongodBin, ['--repair', '--dbpath', dbPath], {
    timeout: 20000,
  });
}

export async function connectDB(): Promise<boolean> {
  const { mongoUri, isProduction } = getEnvConfig();

  if (mongoUri) {
    try {
      mongoose.set('strictQuery', true);
      await mongoose.connect(mongoUri, {
        serverSelectionTimeoutMS: 8000,
        maxPoolSize: 10,
      });
      activeMode = 'atlas';
      lastErrorMessage = '';
      console.log('[AccessPro 360] Connected to MongoDB Atlas');
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to connect to MongoDB Atlas.';
      lastErrorMessage = message;
      activeMode = 'none';
      console.error('[AccessPro 360] MongoDB Atlas connection error:', message);
      return false;
    }
  }

  // Fallback for development/preview when MONGODB_URI is not configured:
  // Launch a real local MongoDB daemon with WiredTiger disk persistence in ./.mongodb-data
  if (isProduction && process.env.ALLOW_EMBEDDED_MONGO !== 'true') {
    lastErrorMessage = 'MONGODB_URI is required in production mode.';
    activeMode = 'none';
    return false;
  }

  const dbPath = path.resolve(process.cwd(), '.mongodb-data');
  fs.mkdirSync(dbPath, { recursive: true });

  try {
    try {
      embeddedServer = await startEmbeddedMongo(dbPath);
    } catch (initialErr) {
      console.warn(
        '[AccessPro 360] Local MongoDB startup hit recovery error, running automatic WiredTiger repair:',
        initialErr instanceof Error ? initialErr.message : initialErr
      );
      try {
        await repairLocalMongoData(dbPath);
        embeddedServer = await startEmbeddedMongo(dbPath);
      } catch (repairErr) {
        console.warn(
          '[AccessPro 360] WiredTiger repair unsuccessful, falling back to clean local storage:',
          repairErr instanceof Error ? repairErr.message : repairErr
        );
        const { MongoMemoryServer: Mms } = await import('mongodb-memory-server');
        embeddedServer = await Mms.create({
          instance: {
            dbName: 'accesspro360',
            storageEngine: 'ephemeralForTest',
          },
        });
      }
    }

    const localUri = embeddedServer.getUri('accesspro360');
    mongoose.set('strictQuery', true);
    await mongoose.connect(localUri, {
      serverSelectionTimeoutMS: 8000,
      maxPoolSize: 10,
    });

    activeMode = 'local_embedded';
    lastErrorMessage = '';
    console.log('[AccessPro 360] Connected to local embedded MongoDB (.mongodb-data)');
    return true;
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to start local embedded MongoDB.';
    lastErrorMessage = message;
    activeMode = 'none';
    console.error('[AccessPro 360] Local MongoDB startup error:', message);
    return false;
  }
}

export async function disconnectDB(): Promise<void> {
  try {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  } catch {
    // ignore disconnect errors during shutdown
  }
  if (embeddedServer) {
    try {
      await embeddedServer.stop();
      embeddedServer = null;
    } catch {
      // ignore stop errors during shutdown
    }
  }
}

export function isDBReady(): boolean {
  return mongoose.connection.readyState === 1;
}

export function getDBStatus(): DbStatus {
  const ready = mongoose.connection.readyState;
  if (ready === 1) {
    if (activeMode === 'atlas') {
      return {
        state: 'connected',
        mode: 'atlas',
        message: 'Connected to MongoDB Atlas.',
      };
    }
    return {
      state: 'connected',
      mode: 'local_embedded',
      message: 'Running on local workspace MongoDB (.mongodb-data). Set MONGODB_URI for cloud Atlas persistence.',
    };
  }
  if (ready === 2) {
    return {
      state: 'connecting',
      mode: activeMode,
      message: 'Connecting to MongoDB...',
    };
  }
  const { mongoUri } = getEnvConfig();
  if (!mongoUri && lastErrorMessage) {
    return {
      state: 'error',
      mode: 'none',
      message: lastErrorMessage,
    };
  }
  return {
    state: mongoUri ? 'error' : 'not_configured',
    mode: 'none',
    message: lastErrorMessage || 'MONGODB_URI is not configured.',
  };
}
