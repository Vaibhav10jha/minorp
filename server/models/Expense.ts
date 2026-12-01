import mongoose, { Document, Schema } from 'mongoose';

export type ExpenseCategory =
  | 'Transportation'
  | 'Labour'
  | 'Loading and unloading'
  | 'Rent'
  | 'Electricity'
  | 'Fuel'
  | 'Maintenance'
  | 'Miscellaneous';

export interface IExpense extends Document {
  expenseId: string;
  category: ExpenseCategory;
  description: string;
  amountPaise: number;
  expenseDate: Date;
  paymentMethod: string;
  notes?: string;
  attachmentUrl?: string;
  recordedBy: mongoose.Types.ObjectId;
  recordedByName: string;
  createdAt: Date;
  updatedAt: Date;
}

const ExpenseSchema = new Schema<IExpense>(
  {
    expenseId: { type: String, required: true, unique: true, trim: true },
    category: {
      type: String,
      enum: [
        'Transportation',
        'Labour',
        'Loading and unloading',
        'Rent',
        'Electricity',
        'Fuel',
        'Maintenance',
        'Miscellaneous',
      ],
      required: true,
    },
    description: { type: String, required: true, trim: true },
    amountPaise: { type: Number, required: true, min: 1 },
    expenseDate: { type: Date, default: Date.now },
    paymentMethod: { type: String, default: 'Cash' },
    notes: { type: String, default: '' },
    attachmentUrl: { type: String, default: '' },
    recordedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    recordedByName: { type: String, required: true },
  },
  { timestamps: true }
);

ExpenseSchema.index({ expenseDate: -1, category: 1 });

export const Expense = mongoose.models.Expense || mongoose.model<IExpense>('Expense', ExpenseSchema);
