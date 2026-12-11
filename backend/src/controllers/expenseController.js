const Expense = require('../models/Expense');
const Group = require('../models/Group');
const { loadAuthorizedGroup } = require('../middleware/auth');
const { calculateSplits, round2 } = require('../utils/splitCalculator');
const { invalidateByPrefix } = require('../config/redis');

function buildMemberLookup(group) {
  const map = new Map();
  for (const m of group.members) {
    map.set(String(m._id), {
      memberId: String(m._id),
      memberName: m.name,
      memberEmail: m.email
    });
  }
  return map;
}

function resolveGroupExpensePayload(group, body) {
  const { title, amount, category, paidByMemberId, splitType = 'equal', participants = [], date, notes } = body;

  if (!title || !String(title).trim()) {
    const err = new Error('Expense title is required');
    err.statusCode = 400;
    throw err;
  }

  const memberMap = buildMemberLookup(group);
  const payer = memberMap.get(String(paidByMemberId));
  if (!payer) {
    const err = new Error('Selected payer is not a member of this group');
    err.statusCode = 400;
    throw err;
  }

  const resolvedParticipants = participants.map((p) => {
    const found = memberMap.get(String(p.memberId || p));
    if (!found) {
      const err = new Error('One or more participants do not belong to this group');
      err.statusCode = 400;
      throw err;
    }
    return {
      ...found,
      amount: p.amount,
      percentage: p.percentage
    };
  });

  const splits = calculateSplits({
    amount,
    splitType,
    participants: resolvedParticipants
  });

  return {
    title: String(title).trim(),
    amount: round2(amount),
    currency: group.currency,
    category: category || 'other',
    paidBy: payer,
    splitType,
    splits,
    date: date ? new Date(date) : new Date(),
    notes: notes ? String(notes).trim() : ''
  };
}

async function getExpenses(req, res, next) {
  try {
    const {
      groupId,
      scope,
      search,
      category,
      splitType,
      paidBy,
      startDate,
      endDate,
      minAmount,
      maxAmount,
      sortBy = 'date_desc',
      page = 1,
      limit = 10
    } = req.query;

    const query = {};
    const userEmail = String(req.user.email).toLowerCase();

    if (groupId) {
      await loadAuthorizedGroup(groupId, req.user);
      query.group = groupId;
    } else if (scope === 'personal') {
      query.group = null;
      query.createdBy = req.user._id;
    } else {
      const userGroups = await Group.find({
        $or: [
          { createdBy: req.user._id },
          { 'members.user': req.user._id },
          { 'members.email': userEmail }
        ]
      })
        .select('_id')
        .lean();

      const groupIds = userGroups.map((g) => g._id);
      query.$or = [{ group: { $in: groupIds } }, { group: null, createdBy: req.user._id }];
    }

    if (category && category !== 'all') query.category = category;
    if (splitType && splitType !== 'all') query.splitType = splitType;
    if (paidBy && paidBy !== 'all') query['paidBy.memberId'] = paidBy;

    if (startDate || endDate) {
      query.date = {};
      if (startDate) query.date.$gte = new Date(startDate);
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        query.date.$lte = end;
      }
    }

    if (minAmount || maxAmount) {
      query.amount = {};
      if (minAmount) query.amount.$gte = Number(minAmount);
      if (maxAmount) query.amount.$lte = Number(maxAmount);
    }

    if (search && String(search).trim()) {
      const escaped = String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const rx = new RegExp(escaped, 'i');
      query.$and = query.$and || [];
      query.$and.push({ $or: [{ title: rx }, { notes: rx }, { 'paidBy.memberName': rx }] });
    }

    const sortOptions = {
      date_desc: { date: -1, createdAt: -1 },
      date_asc: { date: 1, createdAt: 1 },
      amount_desc: { amount: -1, date: -1 },
      amount_asc: { amount: 1, date: -1 }
    };
    const sort = sortOptions[sortBy] || sortOptions.date_desc;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 10));
    const skip = (pageNum - 1) * limitNum;

    const [items, total] = await Promise.all([
      Expense.find(query)
        .populate('group', 'name currency category')
        .sort(sort)
        .skip(skip)
        .limit(limitNum)
        .lean(),
      Expense.countDocuments(query)
    ]);

    res.json({
      items,
      pagination: {
        total,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.max(1, Math.ceil(total / limitNum))
      }
    });
  } catch (err) {
    next(err);
  }
}

async function createExpense(req, res, next) {
  try {
    const { groupId } = req.body;

    if (!groupId) {
      // Personal standalone expense (no group split)
      const { title, amount, category, currency, date, notes } = req.body;
      if (!title || !String(title).trim()) {
        return res.status(400).json({ message: 'Expense title is required' });
      }
      const cleanAmount = round2(amount);
      if (!Number.isFinite(cleanAmount) || cleanAmount <= 0) {
        return res.status(400).json({ message: 'Amount must be greater than 0' });
      }

      const personalSplit = {
        memberId: String(req.user._id),
        memberName: req.user.name,
        memberEmail: req.user.email,
        amount: cleanAmount,
        percentage: 100
      };

      const expense = await Expense.create({
        group: null,
        title: String(title).trim(),
        amount: cleanAmount,
        currency: currency || req.user.defaultCurrency || 'INR',
        category: category || 'other',
        paidBy: {
          memberId: String(req.user._id),
          memberName: req.user.name,
          memberEmail: req.user.email
        },
        splitType: 'equal',
        splits: [personalSplit],
        date: date ? new Date(date) : new Date(),
        notes: notes ? String(notes).trim() : '',
        createdBy: req.user._id
      });

      await invalidateByPrefix('analytics:');
      return res.status(201).json({ expense });
    }

    const { group } = await loadAuthorizedGroup(groupId, req.user);
    const payload = resolveGroupExpensePayload(group, req.body);

    const expense = await Expense.create({
      group: group._id,
      ...payload,
      createdBy: req.user._id
    });

    await Group.updateOne({ _id: group._id }, { $set: { updatedAt: new Date() } });
    await invalidateByPrefix(`group:${group._id}:`);
    await invalidateByPrefix('analytics:');

    res.status(201).json({ expense });
  } catch (err) {
    next(err);
  }
}

async function updateExpense(req, res, next) {
  try {
    const expense = await Expense.findById(req.params.id);
    if (!expense) {
      return res.status(404).json({ message: 'Expense not found' });
    }

    if (!expense.group) {
      if (String(expense.createdBy) !== String(req.user._id)) {
        return res.status(403).json({ message: 'Not authorized to edit this expense' });
      }
      const { title, amount, category, currency, date, notes } = req.body;
      if (title !== undefined) expense.title = String(title).trim();
      if (amount !== undefined) {
        const cleanAmount = round2(amount);
        if (!Number.isFinite(cleanAmount) || cleanAmount <= 0) {
          return res.status(400).json({ message: 'Amount must be greater than 0' });
        }
        expense.amount = cleanAmount;
        expense.splits = [
          {
            memberId: String(req.user._id),
            memberName: req.user.name,
            memberEmail: req.user.email,
            amount: cleanAmount,
            percentage: 100
          }
        ];
      }
      if (category !== undefined) expense.category = category;
      if (currency !== undefined) expense.currency = currency;
      if (date !== undefined) expense.date = new Date(date);
      if (notes !== undefined) expense.notes = String(notes).trim();

      await expense.save();
      await invalidateByPrefix('analytics:');
      return res.json({ expense });
    }

    const { group, isGroupAdmin } = await loadAuthorizedGroup(expense.group, req.user);
    const isCreator = String(expense.createdBy) === String(req.user._id);
    if (!isGroupAdmin && !isCreator) {
      return res.status(403).json({ message: 'Only the creator or a group admin can edit this expense' });
    }

    const payload = resolveGroupExpensePayload(group, {
      title: req.body.title ?? expense.title,
      amount: req.body.amount ?? expense.amount,
      category: req.body.category ?? expense.category,
      paidByMemberId: req.body.paidByMemberId ?? expense.paidBy.memberId,
      splitType: req.body.splitType ?? expense.splitType,
      participants: req.body.participants ?? expense.splits,
      date: req.body.date ?? expense.date,
      notes: req.body.notes ?? expense.notes
    });

    Object.assign(expense, payload);
    await expense.save();

    await invalidateByPrefix(`group:${group._id}:`);
    await invalidateByPrefix('analytics:');

    res.json({ expense });
  } catch (err) {
    next(err);
  }
}

async function deleteExpense(req, res, next) {
  try {
    const expense = await Expense.findById(req.params.id);
    if (!expense) {
      return res.status(404).json({ message: 'Expense not found' });
    }

    if (!expense.group) {
      if (String(expense.createdBy) !== String(req.user._id)) {
        return res.status(403).json({ message: 'Not authorized to delete this expense' });
      }
      await Expense.deleteOne({ _id: expense._id });
      await invalidateByPrefix('analytics:');
      return res.json({ message: 'Expense deleted' });
    }

    const { group, isGroupAdmin } = await loadAuthorizedGroup(expense.group, req.user);
    const isCreator = String(expense.createdBy) === String(req.user._id);
    if (!isGroupAdmin && !isCreator) {
      return res.status(403).json({ message: 'Only the creator or a group admin can delete this expense' });
    }

    await Expense.deleteOne({ _id: expense._id });
    await invalidateByPrefix(`group:${group._id}:`);
    await invalidateByPrefix('analytics:');

    res.json({ message: 'Expense deleted' });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getExpenses,
  createExpense,
  updateExpense,
  deleteExpense
};
