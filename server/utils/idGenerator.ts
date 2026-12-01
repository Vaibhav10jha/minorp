import mongoose from 'mongoose';

const CounterSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  seq: { type: Number, default: 0 },
});

const Counter = mongoose.models.Counter || mongoose.model('Counter', CounterSchema);

export async function getNextSequence(key: string, startAt = 1001): Promise<number> {
  const existing = await Counter.findById(key);
  if (!existing) {
    try {
      await Counter.create({ _id: key, seq: startAt - 1 });
    } catch {
      // Ignore race condition on initial creation
    }
  }
  const updated = await Counter.findByIdAndUpdate(
    key,
    { $inc: { seq: 1 } },
    { new: true, upsert: true }
  );
  return updated.seq;
}

export async function generateBusinessId(prefix: string, key: string, pad = 4, startAt = 1001): Promise<string> {
  const seq = await getNextSequence(key, startAt);
  return `${prefix}-${String(seq).padStart(pad, '0')}`;
}
