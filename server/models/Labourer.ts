import mongoose, { Document, Schema } from 'mongoose';

export interface ILabourer extends Document {
  labourerId: string;
  name: string;
  phone: string;
  role: string;
  dailyWagePaise: number;
  notes?: string;
  isActive: boolean;
  totalJobsCount: number;
  totalEarnedPaise: number;
  totalPaidPaise: number;
  pendingPayablePaise: number;
  createdAt: Date;
  updatedAt: Date;
}

const LabourerSchema = new Schema<ILabourer>(
  {
    labourerId: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true },
    phone: { type: String, default: '', trim: true },
    role: { type: String, default: 'Loader / Hamal', trim: true },
    dailyWagePaise: { type: Number, default: 0, min: 0 },
    notes: { type: String, default: '' },
    isActive: { type: Boolean, default: true },
    totalJobsCount: { type: Number, default: 0, min: 0 },
    totalEarnedPaise: { type: Number, default: 0 },
    totalPaidPaise: { type: Number, default: 0 },
    pendingPayablePaise: { type: Number, default: 0 },
  },
  { timestamps: true }
);

LabourerSchema.index({ name: 1 });
LabourerSchema.index({ isActive: 1, pendingPayablePaise: -1 });

export const Labourer =
  mongoose.models.Labourer || mongoose.model<ILabourer>('Labourer', LabourerSchema);
