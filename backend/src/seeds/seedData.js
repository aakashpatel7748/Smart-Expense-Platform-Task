require('dotenv').config();
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const User = require('../models/User');
const Group = require('../models/Group');
const Expense = require('../models/Expense');
const Settlement = require('../models/Settlement');
const { calculateSplits } = require('../utils/splitCalculator');

async function seed() {
  await connectDB();

  await Promise.all([
    User.deleteMany({}),
    Group.deleteMany({}),
    Expense.deleteMany({}),
    Settlement.deleteMany({})
  ]);

  const aakash = await User.create({
    name: 'Aakash Patel',
    email: 'aakash@example.com',
    password: 'Password@123',
    role: 'admin',
    defaultCurrency: 'INR'
  });

  const rohit = await User.create({
    name: 'Rohit Verma',
    email: 'rohit@example.com',
    password: 'Password@123',
    role: 'user',
    defaultCurrency: 'INR'
  });

  const priya = await User.create({
    name: 'Priya Sharma',
    email: 'priya@example.com',
    password: 'Password@123',
    role: 'user',
    defaultCurrency: 'INR'
  });

  const flatGroup = await Group.create({
    name: 'Bhopal Flatmates',
    description: 'Monthly rent, electricity, groceries and wifi split',
    category: 'home',
    currency: 'INR',
    createdBy: aakash._id,
    members: [
      { user: aakash._id, name: aakash.name, email: aakash.email, role: 'admin' },
      { user: rohit._id, name: rohit.name, email: rohit.email, role: 'member' },
      { user: priya._id, name: priya.name, email: priya.email, role: 'member' }
    ]
  });

  const [mAakash, mRohit, mPriya] = flatGroup.members;

  const tripGroup = await Group.create({
    name: 'Goa Weekend Trip',
    description: 'Hotel booking, scooty rentals and dinner splits',
    category: 'trip',
    currency: 'INR',
    createdBy: aakash._id,
    members: [
      { user: aakash._id, name: aakash.name, email: aakash.email, role: 'admin' },
      { user: rohit._id, name: rohit.name, email: rohit.email, role: 'member' },
      { user: priya._id, name: priya.name, email: priya.email, role: 'member' },
      { user: null, name: 'Karan Mehta', email: 'karan@example.com', role: 'member' }
    ]
  });

  const [tAakash, tRohit, tPriya, tKaran] = tripGroup.members;

  const now = new Date();
  const daysAgo = (d) => new Date(now.getTime() - d * 24 * 60 * 60 * 1000);

  await Expense.insertMany([
    {
      group: flatGroup._id,
      title: 'Monthly Flat Rent',
      amount: 15000,
      currency: 'INR',
      category: 'rent',
      paidBy: { memberId: String(mAakash._id), memberName: mAakash.name, memberEmail: mAakash.email },
      splitType: 'equal',
      splits: calculateSplits({
        amount: 15000,
        splitType: 'equal',
        participants: flatGroup.members.map((m) => ({
          memberId: String(m._id),
          memberName: m.name,
          memberEmail: m.email
        }))
      }),
      date: daysAgo(12),
      notes: 'December house rent transfer',
      createdBy: aakash._id
    },
    {
      group: flatGroup._id,
      title: 'Electricity & Broadband Bill',
      amount: 2400,
      currency: 'INR',
      category: 'utilities',
      paidBy: { memberId: String(mRohit._id), memberName: mRohit.name, memberEmail: mRohit.email },
      splitType: 'percentage',
      splits: calculateSplits({
        amount: 2400,
        splitType: 'percentage',
        participants: [
          { memberId: String(mAakash._id), memberName: mAakash.name, memberEmail: mAakash.email, percentage: 40 },
          { memberId: String(mRohit._id), memberName: mRohit.name, memberEmail: mRohit.email, percentage: 30 },
          { memberId: String(mPriya._id), memberName: mPriya.name, memberEmail: mPriya.email, percentage: 30 }
        ]
      }),
      date: daysAgo(8),
      notes: 'JioFiber + MPEB bill',
      createdBy: rohit._id
    },
    {
      group: flatGroup._id,
      title: 'Weekly Groceries & Milk',
      amount: 1650,
      currency: 'INR',
      category: 'food',
      paidBy: { memberId: String(mPriya._id), memberName: mPriya.name, memberEmail: mPriya.email },
      splitType: 'exact',
      splits: calculateSplits({
        amount: 1650,
        splitType: 'exact',
        participants: [
          { memberId: String(mAakash._id), memberName: mAakash.name, memberEmail: mAakash.email, amount: 650 },
          { memberId: String(mRohit._id), memberName: mRohit.name, memberEmail: mRohit.email, amount: 500 },
          { memberId: String(mPriya._id), memberName: mPriya.name, memberEmail: mPriya.email, amount: 500 }
        ]
      }),
      date: daysAgo(4),
      notes: 'BigBasket order',
      createdBy: priya._id
    },
    {
      group: tripGroup._id,
      title: 'Beach Resort Stay (2 Nights)',
      amount: 12000,
      currency: 'INR',
      category: 'travel',
      paidBy: { memberId: String(tAakash._id), memberName: tAakash.name, memberEmail: tAakash.email },
      splitType: 'equal',
      splits: calculateSplits({
        amount: 12000,
        splitType: 'equal',
        participants: tripGroup.members.map((m) => ({
          memberId: String(m._id),
          memberName: m.name,
          memberEmail: m.email
        }))
      }),
      date: daysAgo(18),
      notes: 'Baga Beach Villa',
      createdBy: aakash._id
    },
    {
      group: tripGroup._id,
      title: 'Seafood Dinner & Drinks',
      amount: 3200,
      currency: 'INR',
      category: 'food',
      paidBy: { memberId: String(tKaran._id), memberName: tKaran.name, memberEmail: tKaran.email },
      splitType: 'equal',
      splits: calculateSplits({
        amount: 3200,
        splitType: 'equal',
        participants: tripGroup.members.map((m) => ({
          memberId: String(m._id),
          memberName: m.name,
          memberEmail: m.email
        }))
      }),
      date: daysAgo(16),
      notes: 'Thalassa dinner',
      createdBy: aakash._id
    },
    {
      group: null,
      title: 'Personal Mobile Recharge & Cloud Plan',
      amount: 899,
      currency: 'INR',
      category: 'utilities',
      paidBy: { memberId: String(aakash._id), memberName: aakash.name, memberEmail: aakash.email },
      splitType: 'equal',
      splits: [
        {
          memberId: String(aakash._id),
          memberName: aakash.name,
          memberEmail: aakash.email,
          amount: 899,
          percentage: 100
        }
      ],
      date: daysAgo(2),
      notes: 'Personal monthly bill',
      createdBy: aakash._id
    }
  ]);

  await Settlement.create([
    {
      group: flatGroup._id,
      fromMember: { memberId: String(mRohit._id), memberName: mRohit.name, memberEmail: mRohit.email },
      toMember: { memberId: String(mAakash._id), memberName: mAakash.name, memberEmail: mAakash.email },
      amount: 2000,
      method: 'upi',
      status: 'completed',
      note: 'Partial rent payment via GPay',
      settledAt: daysAgo(5),
      createdBy: rohit._id
    },
    {
      group: tripGroup._id,
      fromMember: { memberId: String(tPriya._id), memberName: tPriya.name, memberEmail: tPriya.email },
      toMember: { memberId: String(tAakash._id), memberName: tAakash.name, memberEmail: tAakash.email },
      amount: 3000,
      method: 'upi',
      status: 'pending',
      note: 'Resort share promised this weekend',
      settledAt: daysAgo(1),
      createdBy: aakash._id
    }
  ]);

  console.log('Seed completed. Demo user: aakash@example.com / Password@123');
  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error('Seed error:', err);
  process.exit(1);
});
