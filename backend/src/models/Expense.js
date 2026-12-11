const mongoose = require('mongoose');

const splitEntrySchema = new mongoose.Schema(
  {
    memberId: {
      type: String,
      required: true
    },
    memberName: {
      type: String,
      required: true,
      trim: true
    },
    memberEmail: {
      type: String,
      required: true,
      lowercase: true,
      trim: true
    },
    amount: {
      type: Number,
      required: true,
      min: 0
    },
    percentage: {
      type: Number,
      default: null
    }
  },
  { _id: false }
);

const expenseSchema = new mongoose.Schema(
  {
    group: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Group',
      default: null
    },
    title: {
      type: String,
      required: [true, 'Expense title is required'],
      trim: true,
      maxlength: 140
    },
    amount: {
      type: Number,
      required: [true, 'Amount is required'],
      min: [0.01, 'Amount must be greater than 0']
    },
    currency: {
      type: String,
      enum: ['INR', 'USD', 'CAD', 'EUR'],
      default: 'INR'
    },
    category: {
      type: String,
      enum: ['food', 'travel', 'rent', 'utilities', 'shopping', 'entertainment', 'other'],
      default: 'other'
    },
    paidBy: {
      memberId: { type: String, required: true },
      memberName: { type: String, required: true },
      memberEmail: { type: String, required: true, lowercase: true }
    },
    splitType: {
      type: String,
      enum: ['equal', 'exact', 'percentage'],
      default: 'equal'
    },
    splits: {
      type: [splitEntrySchema],
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length >= 1,
        message: 'At least one participant is required'
      }
    },
    date: {
      type: Date,
      default: Date.now
    },
    notes: {
      type: String,
      trim: true,
      default: '',
      maxlength: 400
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    }
  },
  { timestamps: true }
);

expenseSchema.index({ group: 1, date: -1 });
expenseSchema.index({ group: 1, category: 1 });
expenseSchema.index({ createdBy: 1, group: 1, date: -1 });
expenseSchema.index({ title: 'text', notes: 'text' });

module.exports = mongoose.model('Expense', expenseSchema);
