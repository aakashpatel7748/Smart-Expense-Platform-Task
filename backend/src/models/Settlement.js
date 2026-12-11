const mongoose = require('mongoose');

const settlementSchema = new mongoose.Schema(
  {
    group: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Group',
      required: true
    },
    fromMember: {
      memberId: { type: String, required: true },
      memberName: { type: String, required: true },
      memberEmail: { type: String, required: true, lowercase: true }
    },
    toMember: {
      memberId: { type: String, required: true },
      memberName: { type: String, required: true },
      memberEmail: { type: String, required: true, lowercase: true }
    },
    amount: {
      type: Number,
      required: [true, 'Settlement amount is required'],
      min: [0.01, 'Amount must be greater than 0']
    },
    method: {
      type: String,
      enum: ['upi', 'cash', 'bank_transfer', 'card', 'other'],
      default: 'upi'
    },
    status: {
      type: String,
      enum: ['pending', 'completed'],
      default: 'completed'
    },
    note: {
      type: String,
      trim: true,
      default: '',
      maxlength: 240
    },
    settledAt: {
      type: Date,
      default: Date.now
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    }
  },
  { timestamps: true }
);

settlementSchema.index({ group: 1, status: 1, settledAt: -1 });

module.exports = mongoose.model('Settlement', settlementSchema);
