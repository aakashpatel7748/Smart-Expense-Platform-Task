const test = require('node:test');
const assert = require('node:assert/strict');
const { calculateSplits, calculateGroupBalances } = require('../src/utils/splitCalculator');

const members = [
  { _id: 'm1', name: 'Aakash', email: 'aakash@example.com', role: 'admin' },
  { _id: 'm2', name: 'Rohit', email: 'rohit@example.com', role: 'member' },
  { _id: 'm3', name: 'Priya', email: 'priya@example.com', role: 'member' }
];

test('equal split distributes odd paise without rounding drift', () => {
  const splits = calculateSplits({
    amount: 100,
    splitType: 'equal',
    participants: members.map((m) => ({
      memberId: m._id,
      memberName: m.name,
      memberEmail: m.email
    }))
  });

  const sum = splits.reduce((acc, s) => acc + s.amount, 0);
  assert.equal(Number(sum.toFixed(2)), 100);
  assert.equal(splits[0].amount, 33.34);
  assert.equal(splits[1].amount, 33.33);
  assert.equal(splits[2].amount, 33.33);
});

test('exact split throws when sum mismatches total amount', () => {
  assert.throws(
    () =>
      calculateSplits({
        amount: 500,
        splitType: 'exact',
        participants: [
          { memberId: 'm1', memberName: 'Aakash', memberEmail: 'aakash@example.com', amount: 200 },
          { memberId: 'm2', memberName: 'Rohit', memberEmail: 'rohit@example.com', amount: 250 }
        ]
      }),
    /must equal expense amount/
  );
});

test('percentage split validates 100% and handles fractional cents cleanly', () => {
  const splits = calculateSplits({
    amount: 333,
    splitType: 'percentage',
    participants: [
      { memberId: 'm1', memberName: 'Aakash', memberEmail: 'aakash@example.com', percentage: 50 },
      { memberId: 'm2', memberName: 'Rohit', memberEmail: 'rohit@example.com', percentage: 30 },
      { memberId: 'm3', memberName: 'Priya', memberEmail: 'priya@example.com', percentage: 20 }
    ]
  });

  const sum = splits.reduce((acc, s) => acc + s.amount, 0);
  assert.equal(Number(sum.toFixed(2)), 333);
});

test('group balances and debt simplification adjust properly after completed settlement', () => {
  const expenses = [
    {
      amount: 900,
      category: 'food',
      date: new Date('2026-12-01'),
      paidBy: { memberId: 'm1', memberName: 'Aakash', memberEmail: 'aakash@example.com' },
      splits: [
        { memberId: 'm1', memberName: 'Aakash', memberEmail: 'aakash@example.com', amount: 300 },
        { memberId: 'm2', memberName: 'Rohit', memberEmail: 'rohit@example.com', amount: 300 },
        { memberId: 'm3', memberName: 'Priya', memberEmail: 'priya@example.com', amount: 300 }
      ]
    }
  ];

  const initial = calculateGroupBalances({ members, expenses, settlements: [] });
  assert.equal(initial.totalGroupSpend, 900);
  assert.equal(initial.outstandingBalance, 600);
  assert.equal(initial.suggestedSettlements.length, 2);

  const afterPartial = calculateGroupBalances({
    members,
    expenses,
    settlements: [
      {
        fromMember: { memberId: 'm2', memberName: 'Rohit', memberEmail: 'rohit@example.com' },
        toMember: { memberId: 'm1', memberName: 'Aakash', memberEmail: 'aakash@example.com' },
        amount: 300,
        status: 'completed'
      },
      {
        fromMember: { memberId: 'm3', memberName: 'Priya', memberEmail: 'priya@example.com' },
        toMember: { memberId: 'm1', memberName: 'Aakash', memberEmail: 'aakash@example.com' },
        amount: 100,
        status: 'pending'
      }
    ]
  });

  assert.equal(afterPartial.totalSettled, 300);
  assert.equal(afterPartial.recordedPendingAmount, 100);
  assert.equal(afterPartial.outstandingBalance, 300);
  assert.equal(afterPartial.suggestedSettlements.length, 1);
  assert.equal(afterPartial.suggestedSettlements[0].from.name, 'Priya');
  assert.equal(afterPartial.suggestedSettlements[0].amount, 300);
});
