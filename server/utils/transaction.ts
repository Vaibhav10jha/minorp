import mongoose, { ClientSession } from 'mongoose';
import { isReplicaSetConnected } from '../config/db';

/**
 * Runs work inside a MongoDB ACID transaction when connected to a replica set / Atlas.
 * Falls back cleanly when running on a standalone local mongod instance.
 */
export async function runInTransaction<T>(
  work: (session: ClientSession | null) => Promise<T>
): Promise<T> {
  if (!isReplicaSetConnected()) {
    return work(null);
  }

  const session = await mongoose.startSession();
  try {
    let result!: T;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } catch (err: any) {
    if (
      typeof err?.message === 'string' &&
      err.message.includes('Transaction numbers are only allowed on a replica set')
    ) {
      return work(null);
    }
    throw err;
  } finally {
    await session.endSession();
  }
}
