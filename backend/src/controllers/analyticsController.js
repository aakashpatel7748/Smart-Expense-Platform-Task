const Group = require('../models/Group');
const Expense = require('../models/Expense');
const Settlement = require('../models/Settlement');
const { calculateGroupBalances, round2 } = require('../utils/splitCalculator');
const { getCache, setCache, getRedisStatus } = require('../config/redis');

async function getOverview(req, res, next) {
  try {
    const userId = String(req.user._id);
    const userEmail = String(req.user.email).toLowerCase();
    const cacheKey = `analytics:overview:${userId}`;

    const cached = await getCache(cacheKey);
    if (cached) {
      res.set('X-Cache', 'HIT');
      return res.json({ ...cached, cacheStatus: getRedisStatus() });
    }

    const groups = await Group.find({
      $or: [{ createdBy: req.user._id }, { 'members.user': req.user._id }, { 'members.email': userEmail }]
    })
      .sort({ updatedAt: -1 })
      .lean();

    const groupIds = groups.map((g) => g._id);

    const [groupExpenses, personalExpenses, settlements] = await Promise.all([
      Expense.find({ group: { $in: groupIds } }).sort({ date: -1 }).lean(),
      Expense.find({ group: null, createdBy: req.user._id }).sort({ date: -1 }).lean(),
      Settlement.find({ group: { $in: groupIds } }).lean()
    ]);

    const expByGroup = new Map();
    for (const exp of groupExpenses) {
      const k = String(exp.group);
      if (!expByGroup.has(k)) expByGroup.set(k, []);
      expByGroup.get(k).push(exp);
    }

    const stByGroup = new Map();
    for (const st of settlements) {
      const k = String(st.group);
      if (!stByGroup.has(k)) stByGroup.set(k, []);
      stByGroup.get(k).push(st);
    }

    let totalYouOwe = 0;
    let totalOwedToYou = 0;
    let totalGroupSpend = 0;
    let myGroupShareTotal = 0;
    const pendingItems = [];
    const groupSummaries = [];
    const categoryTotals = {};
    const monthlyTotals = {};

    for (const g of groups) {
      const gId = String(g._id);
      const gExps = expByGroup.get(gId) || [];
      const gSts = stByGroup.get(gId) || [];

      const summary = calculateGroupBalances({
        members: g.members,
        expenses: gExps,
        settlements: gSts
      });

      totalGroupSpend = round2(totalGroupSpend + summary.totalGroupSpend);

      const me = summary.memberSummaries.find(
        (m) => m.email === userEmail || String(m.memberId) === userId
      );

      if (me) {
        myGroupShareTotal = round2(myGroupShareTotal + me.totalShare);
        if (me.netBalance > 0) totalOwedToYou = round2(totalOwedToYou + me.netBalance);
        if (me.netBalance < 0) totalYouOwe = round2(totalYouOwe + Math.abs(me.netBalance));
      }

      for (const s of summary.suggestedSettlements) {
        if (s.from.email === userEmail || s.to.email === userEmail) {
          pendingItems.push({
            groupId: g._id,
            groupName: g.name,
            currency: g.currency,
            ...s
          });
        }
      }

      for (const c of summary.categoryBreakdown) {
        categoryTotals[c.category] = round2((categoryTotals[c.category] || 0) + c.amount);
      }
      for (const m of summary.monthlyTrend) {
        monthlyTotals[m.month] = round2((monthlyTotals[m.month] || 0) + m.amount);
      }

      groupSummaries.push({
        _id: g._id,
        name: g.name,
        category: g.category,
        currency: g.currency,
        memberCount: g.members.length,
        totalSpend: summary.totalGroupSpend,
        outstandingBalance: summary.outstandingBalance,
        myNetBalance: me ? me.netBalance : 0
      });
    }

    let totalPersonalSpend = 0;
    for (const pExp of personalExpenses) {
      totalPersonalSpend = round2(totalPersonalSpend + pExp.amount);
      const cat = pExp.category || 'other';
      categoryTotals[cat] = round2((categoryTotals[cat] || 0) + pExp.amount);

      const d = pExp.date ? new Date(pExp.date) : new Date();
      const monthKey = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
      monthlyTotals[monthKey] = round2((monthlyTotals[monthKey] || 0) + pExp.amount);
    }

    const recentExpenses = [...groupExpenses, ...personalExpenses]
      .sort((a, b) => new Date(b.date) - new Date(a.date))
      .slice(0, 6);

    const categoryBreakdown = Object.entries(categoryTotals)
      .map(([category, amount]) => ({ category, amount }))
      .sort((a, b) => b.amount - a.amount);

    const monthlyTrend = Object.entries(monthlyTotals)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, amount]) => ({ month, amount }));

    const payload = {
      stats: {
        groupCount: groups.length,
        totalGroupSpend,
        totalPersonalSpend,
        myIndividualTotal: round2(myGroupShareTotal + totalPersonalSpend),
        totalYouOwe,
        totalOwedToYou,
        netBalance: round2(totalOwedToYou - totalYouOwe)
      },
      pendingItems,
      groupSummaries,
      recentExpenses,
      categoryBreakdown,
      monthlyTrend
    };

    await setCache(cacheKey, payload, 90);
    res.set('X-Cache', 'MISS');
    res.json({ ...payload, cacheStatus: getRedisStatus() });
  } catch (err) {
    next(err);
  }
}

module.exports = { getOverview };
