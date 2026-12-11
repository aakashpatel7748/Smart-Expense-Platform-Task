function round2(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

function toCents(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100);
}

function fromCents(cents) {
  return Number((cents / 100).toFixed(2));
}

function createApiError(message, statusCode = 400) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

/**
 * Computes validated split entries so the sum always matches total amount to the exact cent.
 */
function calculateSplits({ amount, splitType = 'equal', participants }) {
  const totalAmount = round2(amount);
  const totalCents = toCents(totalAmount);

  if (!Number.isFinite(totalAmount) || totalCents <= 0) {
    throw createApiError('Expense amount must be greater than 0');
  }
  if (!Array.isArray(participants) || participants.length === 0) {
    throw createApiError('Select at least one participant');
  }

  const seen = new Set();
  for (const p of participants) {
    const id = String(p.memberId);
    if (seen.has(id)) {
      throw createApiError('Duplicate participant in split list');
    }
    seen.add(id);
  }

  if (splitType === 'equal') {
    const n = participants.length;
    const base = Math.floor(totalCents / n);
    let remainder = totalCents % n;

    return participants.map((p) => {
      const shareCents = base + (remainder > 0 ? 1 : 0);
      if (remainder > 0) remainder -= 1;
      return {
        memberId: String(p.memberId),
        memberName: p.memberName,
        memberEmail: String(p.memberEmail).toLowerCase(),
        amount: fromCents(shareCents),
        percentage: round2(100 / n)
      };
    });
  }

  if (splitType === 'exact') {
    let sumCents = 0;
    const mapped = participants.map((p) => {
      const val = Number(p.amount);
      if (!Number.isFinite(val) || val < 0) {
        throw createApiError(`Invalid exact amount for ${p.memberName}`);
      }
      const cents = toCents(val);
      sumCents += cents;
      return {
        memberId: String(p.memberId),
        memberName: p.memberName,
        memberEmail: String(p.memberEmail).toLowerCase(),
        amount: fromCents(cents),
        percentage: null
      };
    });

    if (sumCents !== totalCents) {
      throw createApiError(
        `Exact split total (${fromCents(sumCents)}) must equal expense amount (${fromCents(totalCents)})`
      );
    }
    return mapped;
  }

  if (splitType === 'percentage') {
    let pctSum = 0;
    const rawShares = participants.map((p, idx) => {
      const pct = Number(p.percentage);
      if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
        throw createApiError(`Invalid percentage for ${p.memberName}`);
      }
      pctSum += pct;
      const exactCents = (totalCents * pct) / 100;
      const floorCents = Math.floor(exactCents);
      return {
        idx,
        p,
        pct: round2(pct),
        floorCents,
        fraction: exactCents - floorCents
      };
    });

    if (Math.abs(pctSum - 100) > 0.05) {
      throw createApiError(`Percentages must sum to 100% (currently ${round2(pctSum)}%)`);
    }

    const allocated = rawShares.reduce((acc, item) => acc + item.floorCents, 0);
    let leftover = totalCents - allocated;

    // Distribute leftover cents by largest fractional remainder
    const byFraction = [...rawShares].sort((a, b) => b.fraction - a.fraction);
    for (let i = 0; i < byFraction.length && leftover > 0; i += 1) {
      byFraction[i].floorCents += 1;
      leftover -= 1;
    }

    return rawShares.map((item) => ({
      memberId: String(item.p.memberId),
      memberName: item.p.memberName,
      memberEmail: String(item.p.memberEmail).toLowerCase(),
      amount: fromCents(item.floorCents),
      percentage: item.pct
    }));
  }

  throw createApiError(`Unsupported split type: ${splitType}`);
}

/**
 * Calculates per-member balances and simplified minimum-transfer settlement suggestions.
 */
function calculateGroupBalances({ members = [], expenses = [], settlements = [] }) {
  const ledger = new Map();

  const ensureEntry = (member) => {
    const id = String(member.memberId || member._id);
    if (!ledger.has(id)) {
      ledger.set(id, {
        memberId: id,
        name: member.memberName || member.name || 'Member',
        email: String(member.memberEmail || member.email || '').toLowerCase(),
        role: member.role || 'member',
        paidCents: 0,
        shareCents: 0,
        settledOutCents: 0,
        settledInCents: 0,
        pendingOutCents: 0,
        pendingInCents: 0
      });
    }
    return ledger.get(id);
  };

  for (const m of members) {
    ensureEntry(m);
  }

  let totalSpendCents = 0;
  const categoryTotals = {};
  const monthlyTotals = {};

  for (const exp of expenses) {
    const expCents = toCents(exp.amount);
    totalSpendCents += expCents;

    const cat = exp.category || 'other';
    categoryTotals[cat] = (categoryTotals[cat] || 0) + expCents;

    const d = exp.date ? new Date(exp.date) : new Date();
    const monthKey = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    monthlyTotals[monthKey] = (monthlyTotals[monthKey] || 0) + expCents;

    const payer = ensureEntry(exp.paidBy);
    payer.paidCents += expCents;

    for (const sp of exp.splits || []) {
      const participant = ensureEntry(sp);
      participant.shareCents += toCents(sp.amount);
    }
  }

  let totalSettledCents = 0;
  let recordedPendingCents = 0;

  for (const st of settlements) {
    const stCents = toCents(st.amount);
    const from = ensureEntry(st.fromMember);
    const to = ensureEntry(st.toMember);

    if (st.status === 'completed') {
      totalSettledCents += stCents;
      from.settledOutCents += stCents;
      to.settledInCents += stCents;
    } else if (st.status === 'pending') {
      recordedPendingCents += stCents;
      from.pendingOutCents += stCents;
      to.pendingInCents += stCents;
    }
  }

  const memberSummaries = [];
  const creditors = [];
  const debtors = [];

  for (const entry of ledger.values()) {
    const netCents =
      entry.paidCents - entry.shareCents + entry.settledOutCents - entry.settledInCents;

    memberSummaries.push({
      memberId: entry.memberId,
      name: entry.name,
      email: entry.email,
      role: entry.role,
      totalPaid: fromCents(entry.paidCents),
      totalShare: fromCents(entry.shareCents),
      settledPaid: fromCents(entry.settledOutCents),
      settledReceived: fromCents(entry.settledInCents),
      pendingOut: fromCents(entry.pendingOutCents),
      pendingIn: fromCents(entry.pendingInCents),
      netBalance: fromCents(netCents)
    });

    if (netCents > 0) {
      creditors.push({
        memberId: entry.memberId,
        name: entry.name,
        email: entry.email,
        cents: netCents
      });
    } else if (netCents < 0) {
      debtors.push({
        memberId: entry.memberId,
        name: entry.name,
        email: entry.email,
        cents: -netCents
      });
    }
  }

  creditors.sort((a, b) => b.cents - a.cents);
  debtors.sort((a, b) => b.cents - a.cents);

  const suggestedSettlements = [];
  let i = 0;
  let j = 0;

  while (i < debtors.length && j < creditors.length) {
    const debtor = debtors[i];
    const creditor = creditors[j];
    const transferCents = Math.min(debtor.cents, creditor.cents);

    if (transferCents > 0) {
      suggestedSettlements.push({
        from: {
          memberId: debtor.memberId,
          name: debtor.name,
          email: debtor.email
        },
        to: {
          memberId: creditor.memberId,
          name: creditor.name,
          email: creditor.email
        },
        amount: fromCents(transferCents)
      });
    }

    debtor.cents -= transferCents;
    creditor.cents -= transferCents;
    if (debtor.cents === 0) i += 1;
    if (creditor.cents === 0) j += 1;
  }

  const outstandingBalance = suggestedSettlements.reduce(
    (sum, s) => round2(sum + s.amount),
    0
  );

  const categoryBreakdown = Object.entries(categoryTotals)
    .map(([category, cents]) => ({ category, amount: fromCents(cents) }))
    .sort((a, b) => b.amount - a.amount);

  const monthlyTrend = Object.entries(monthlyTotals)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, cents]) => ({ month, amount: fromCents(cents) }));

  return {
    totalGroupSpend: fromCents(totalSpendCents),
    totalSettled: fromCents(totalSettledCents),
    recordedPendingAmount: fromCents(recordedPendingCents),
    outstandingBalance,
    memberSummaries,
    suggestedSettlements,
    categoryBreakdown,
    monthlyTrend
  };
}

module.exports = {
  round2,
  toCents,
  fromCents,
  calculateSplits,
  calculateGroupBalances
};
