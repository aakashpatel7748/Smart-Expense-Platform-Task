const Settlement = require('../models/Settlement');
const Group = require('../models/Group');
const { loadAuthorizedGroup } = require('../middleware/auth');
const { round2 } = require('../utils/splitCalculator');
const { invalidateByPrefix } = require('../config/redis');

async function getSettlements(req, res, next) {
  try {
    const { groupId, status } = req.query;
    const query = {};

    if (groupId) {
      await loadAuthorizedGroup(groupId, req.user);
      query.group = groupId;
    } else {
      const userEmail = String(req.user.email).toLowerCase();
      const userGroups = await Group.find({
        $or: [
          { createdBy: req.user._id },
          { 'members.user': req.user._id },
          { 'members.email': userEmail }
        ]
      })
        .select('_id')
        .lean();
      query.group = { $in: userGroups.map((g) => g._id) };
    }

    if (status && ['pending', 'completed'].includes(status)) {
      query.status = status;
    }

    const settlements = await Settlement.find(query)
      .populate('group', 'name currency')
      .sort({ settledAt: -1, createdAt: -1 })
      .lean();

    res.json({ settlements });
  } catch (err) {
    next(err);
  }
}

async function createSettlement(req, res, next) {
  try {
    const { groupId, fromMemberId, toMemberId, amount, method, status, note, settledAt } = req.body;
    if (!groupId || !fromMemberId || !toMemberId) {
      return res.status(400).json({ message: 'Group, payer and receiver are required' });
    }
    if (String(fromMemberId) === String(toMemberId)) {
      return res.status(400).json({ message: 'Payer and receiver cannot be the same member' });
    }

    const cleanAmount = round2(amount);
    if (!Number.isFinite(cleanAmount) || cleanAmount <= 0) {
      return res.status(400).json({ message: 'Settlement amount must be greater than 0' });
    }

    const { group } = await loadAuthorizedGroup(groupId, req.user);
    const fromMember = group.members.id(fromMemberId);
    const toMember = group.members.id(toMemberId);

    if (!fromMember || !toMember) {
      return res.status(400).json({ message: 'Both members must belong to this group' });
    }

    const settlement = await Settlement.create({
      group: group._id,
      fromMember: {
        memberId: String(fromMember._id),
        memberName: fromMember.name,
        memberEmail: fromMember.email
      },
      toMember: {
        memberId: String(toMember._id),
        memberName: toMember.name,
        memberEmail: toMember.email
      },
      amount: cleanAmount,
      method: method || 'upi',
      status: status === 'pending' ? 'pending' : 'completed',
      note: note ? String(note).trim() : '',
      settledAt: settledAt ? new Date(settledAt) : new Date(),
      createdBy: req.user._id
    });

    await invalidateByPrefix(`group:${group._id}:`);
    await invalidateByPrefix('analytics:');

    res.status(201).json({ settlement });
  } catch (err) {
    next(err);
  }
}

async function updateSettlement(req, res, next) {
  try {
    const settlement = await Settlement.findById(req.params.id);
    if (!settlement) {
      return res.status(404).json({ message: 'Settlement record not found' });
    }

    const { group, isGroupAdmin } = await loadAuthorizedGroup(settlement.group, req.user);
    const isCreator = String(settlement.createdBy) === String(req.user._id);
    if (!isGroupAdmin && !isCreator) {
      return res.status(403).json({ message: 'Only the creator or a group admin can edit this settlement' });
    }

    const { amount, method, status, note, settledAt } = req.body;
    if (amount !== undefined) {
      const cleanAmount = round2(amount);
      if (!Number.isFinite(cleanAmount) || cleanAmount <= 0) {
        return res.status(400).json({ message: 'Settlement amount must be greater than 0' });
      }
      settlement.amount = cleanAmount;
    }
    if (method !== undefined) settlement.method = method;
    if (status !== undefined && ['pending', 'completed'].includes(status)) {
      settlement.status = status;
      if (status === 'completed' && !settledAt) {
        settlement.settledAt = new Date();
      }
    }
    if (note !== undefined) settlement.note = String(note).trim();
    if (settledAt !== undefined) settlement.settledAt = new Date(settledAt);

    await settlement.save();
    await invalidateByPrefix(`group:${group._id}:`);
    await invalidateByPrefix('analytics:');

    res.json({ settlement });
  } catch (err) {
    next(err);
  }
}

async function deleteSettlement(req, res, next) {
  try {
    const settlement = await Settlement.findById(req.params.id);
    if (!settlement) {
      return res.status(404).json({ message: 'Settlement record not found' });
    }

    const { group, isGroupAdmin } = await loadAuthorizedGroup(settlement.group, req.user);
    const isCreator = String(settlement.createdBy) === String(req.user._id);
    if (!isGroupAdmin && !isCreator) {
      return res.status(403).json({ message: 'Only the creator or a group admin can delete this settlement' });
    }

    await Settlement.deleteOne({ _id: settlement._id });
    await invalidateByPrefix(`group:${group._id}:`);
    await invalidateByPrefix('analytics:');

    res.json({ message: 'Settlement deleted' });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getSettlements,
  createSettlement,
  updateSettlement,
  deleteSettlement
};
