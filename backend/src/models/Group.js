const mongoose = require('mongoose');

const groupMemberSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80
    },
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true
    },
    role: {
      type: String,
      enum: ['admin', 'member'],
      default: 'member'
    },
    joinedAt: {
      type: Date,
      default: Date.now
    }
  },
  { _id: true }
);

const groupSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Group name is required'],
      trim: true,
      maxlength: 100
    },
    description: {
      type: String,
      trim: true,
      default: '',
      maxlength: 300
    },
    category: {
      type: String,
      enum: ['trip', 'home', 'friends', 'office', 'other'],
      default: 'other'
    },
    currency: {
      type: String,
      enum: ['INR', 'USD', 'CAD', 'EUR'],
      default: 'INR'
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    members: {
      type: [groupMemberSchema],
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length >= 1,
        message: 'A group must have at least one member'
      }
    }
  },
  { timestamps: true }
);

groupSchema.index({ createdBy: 1, updatedAt: -1 });
groupSchema.index({ 'members.email': 1 });
groupSchema.index({ 'members.user': 1 });

module.exports = mongoose.model('Group', groupSchema);
