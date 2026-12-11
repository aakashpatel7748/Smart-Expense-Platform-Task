const Group = require('../models/Group');
const User = require('../models/User');
const Expense = require('../models/Expense');
const Settlement = require('../models/Settlement');
const { loadAuthorizedGroup } = require('../middleware/auth');
const { calculateGroupBalances } = require('../utils/splitCalculator');
const { getCache, setCache, invalidateByPrefix } = require('../config/redis');

async function getGroups(req, res, next) {
  try {
    const userId = req.user._id;
    const userEmail = String(req.user.email).toLowerCase();

    const groups = await Group.find({
      $or: [{ createdBy: userId }, { 'members.user': userId }, { 'members.email': userEmail }]
    })
      .sort({ updatedAt: -1 })
      .lean();

    const groupIds = groups.map((g) => g._id);
    const [expenses, settlements] = await Promise.all([
      Expense.find({ group: { $in: groupIds } }).lean(),
      Settlement.find({ group: { $in: groupIds } }).lean()
    ]);

    const expByGroup = new Map();
    for (const exp of expenses) {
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

    const enriched = groups.map((g) => {
      const gId = String(g._id);
      const summary = calculateGroupBalances({
        members: g.members,
        expenses: expByGroup.get(gId) || [],
        settlements: stByGroup.get(gId) || []
      });

      const me = summary.memberSummaries.find(
        (m) => m.email === userEmail || String(m.memberId) === String(userId)
      );

      return {
        ...g,
        totalSpend: summary.totalGroupSpend,
        outstandingBalance: summary.outstandingBalance,
        expenseCount: (expByGroup.get(gId) || []).length,
        myNetBalance: me ? me.netBalance : 0
      };
    });

    res.json({ groups: enriched });
  } catch (err) {
    next(err);
  }
}

async function createGroup(req, res, next) {
  try {
    const { name, description, category, currency, members = [] } = req.body;
    if (!name || !String(name).trim()) {
      return res.status(400).json({ message: 'Group name is required' });
    }

    const creatorEmail = String(req.user.email).toLowerCase();
    const memberList = [
      {
        user: req.user._id,
        name: req.user.name,
        email: creatorEmail,
        role: 'admin'
      }
    ];

    const seenEmails = new Set([creatorEmail]);
    for (const m of members) {
      if (!m?.name || !m?.email) continue;
      const mEmail = String(m.email).trim().toLowerCase();
      if (seenEmails.has(mEmail)) continue;
      seenEmails.add(mEmail);

      const linkedUser = await User.findOne({ email: mEmail }).select('_id').lean();
      memberList.push({
        user: linkedUser?._id || null,
        name: String(m.name).trim(),
        email: mEmail,
        role: m.role === 'admin' ? 'admin' : 'member'
      });
    }

    const group = await Group.create({
      name: String(name).trim(),
      description: description ? String(description).trim() : '',
      category: category || 'other',
      currency: currency || req.user.defaultCurrency || 'INR',
      createdBy: req.user._id,
      members: memberList
    });

    await invalidateByPrefix('analytics:');
    res.status(201).json({ group });
  } catch (err) {
    next(err);
  }
}

async function getGroupById(req, res, next) {
  try {
    const { group, isGroupAdmin } = await loadAuthorizedGroup(req.params.id, req.user);
    res.json({ group, isGroupAdmin });
  } catch (err) {
    next(err);
  }
}

async function getGroupSummary(req, res, next) {
  try {
    const groupId = req.params.id;
    const { group, isGroupAdmin } = await loadAuthorizedGroup(groupId, req.user);

    const cacheKey = `group:${groupId}:summary`;
    const cached = await getCache(cacheKey);
    if (cached) {
      res.set('X-Cache', 'HIT');
      return res.json({ ...cached, isGroupAdmin });
    }

    const [expenses, settlements] = await Promise.all([
      Expense.find({ group: group._id }).sort({ date: -1 }).lean(),
      Settlement.find({ group: group._id }).sort({ settledAt: -1 }).lean()
    ]);

    const summary = calculateGroupBalances({
      members: group.members,
      expenses,
      settlements
    });

    const payload = {
      group,
      ...summary
    };

    await setCache(cacheKey, payload, 120);
    res.set('X-Cache', 'MISS');
    res.json({ ...payload, isGroupAdmin });
  } catch (err) {
    next(err);
  }
}

async function updateGroup(req, res, next) {
  try {
    const { group, isGroupAdmin } = await loadAuthorizedGroup(req.params.id, req.user);
    if (!isGroupAdmin) {
      return res.status(403).json({ message: 'Only group admins can update group settings' });
    }

    const { name, description, category, currency } = req.body;
    if (name !== undefined) {
      if (!String(name).trim()) {
        return res.status(400).json({ message: 'Group name cannot be empty' });
      }
      group.name = String(name).trim();
    }
    if (description !== undefined) group.description = String(description).trim();
    if (category !== undefined) group.category = category;
    if (currency !== undefined) group.currency = currency;

    await group.save();
    await invalidateByPrefix(`group:${group._id}:`);
    await invalidateByPrefix('analytics:');

    res.json({ group });
  } catch (err) {
    next(err);
  }
}

async function deleteGroup(req, res, next) {
  try {
    const { group, isGroupAdmin } = await loadAuthorizedGroup(req.params.id, req.user);
    if (!isGroupAdmin) {
      return res.status(403).json({ message: 'Only group admins can delete a group' });
    }

    await Promise.all([
      Expense.deleteMany({ group: group._id }),
      Settlement.deleteMany({ group: group._id }),
      Group.deleteOne({ _id: group._id })
    ]);

    await invalidateByPrefix(`group:${group._id}:`);
    await invalidateByPrefix('analytics:');

    res.json({ message: 'Group and related records deleted' });
  } catch (err) {
    next(err);
  }
}

async function addMember(req, res, next) {
  try {
    const { group, isGroupAdmin } = await loadAuthorizedGroup(req.params.id, req.user);
    if (!isGroupAdmin) {
      return res.status(403).json({ message: 'Only group admins can add members' });
    }

    const { name, email, role } = req.body;
    if (!name || !email) {
      return res.status(400).json({ message: 'Member name and email are required' });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const exists = group.members.some((m) => m.email === normalizedEmail);
    if (exists) {
      return res.status(409).json({ message: 'Member with this email already exists in group' });
    }

    const linkedUser = await User.findOne({ email: normalizedEmail }).select('_id').lean();
    group.members.push({
      user: linkedUser?._id || null,
      name: String(name).trim(),
      email: normalizedEmail,
      role: role === 'admin' ? 'admin' : 'member'
    });

    await group.save();
    await invalidateByPrefix(`group:${group._id}:`);
    await invalidateByPrefix('analytics:');

    res.status(201).json({ group });
  } catch (err) {
    next(err);
  }
}

async function updateMember(req, res, next) {
  try {
    const { group, isGroupAdmin } = await loadAuthorizedGroup(req.params.id, req.user);
    if (!isGroupAdmin) {
      return res.status(403).json({ message: 'Only group admins can manage member roles' });
    }

    const member = group.members.id(req.params.memberId);
    if (!member) {
      return res.status(404).json({ message: 'Member not found' });
    }

    const { name, role } = req.body;
    if (name !== undefined && String(name).trim()) {
      member.name = String(name).trim();
    }
    if (role !== undefined && ['admin', 'member'].includes(role)) {
      if (member.role === 'admin' && role === 'member') {
        const adminCount = group.members.filter((m) => m.role === 'admin').length;
        if (adminCount <= 1) {
          return res.status(400).json({ message: 'Group must have at least one admin' });
        }
      }
      member.role = role;
    }

    await group.save();
    await invalidateByPrefix(`group:${group._id}:`);
    await invalidateByPrefix('analytics:');

    res.json({ group });
  } catch (err) {
    next(err);
  }
}

async function removeMember(req, res, next) {
  try {
    const { group, isGroupAdmin } = await loadAuthorizedGroup(req.params.id, req.user);
    if (!isGroupAdmin) {
      return res.status(403).json({ message: 'Only group admins can remove members' });
    }

    const member = group.members.id(req.params.memberId);
    if (!member) {
      return res.status(404).json({ message: 'Member not found' });
    }
    if (group.members.length <= 1) {
      return res.status(400).json({ message: 'Cannot remove the last remaining member' });
    }

    const memberIdStr = String(member._id);
    const hasActivity = await Expense.exists({
      group: group._id,
      $or: [{ 'paidBy.memberId': memberIdStr }, { 'splits.memberId': memberIdStr }]
    });

    if (hasActivity) {
      return res.status(400).json({
        message: 'Cannot remove a member involved in existing group expenses. Delete or update those expenses first.'
      });
    }

    group.members.pull({ _id: member._id });
    await group.save();
    await invalidateByPrefix(`group:${group._id}:`);
    await invalidateByPrefix('analytics:');

    res.json({ group });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getGroups,
  createGroup,
  getGroupById,
  getGroupSummary,
  updateGroup,
  deleteGroup,
  addMember,
  updateMember,
  removeMember
};
