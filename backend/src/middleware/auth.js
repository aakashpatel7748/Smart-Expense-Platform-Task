const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Group = require('../models/Group');

async function protect(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ message: 'Not authorized, token missing' });
    }

    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    const user = await User.findById(decoded.id).select('-password').lean();
    if (!user) {
      return res.status(401).json({ message: 'User account not found' });
    }

    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ message: 'Invalid or expired token' });
  }
}

function findUserMemberInGroup(group, user) {
  if (!group || !user) return null;
  const userId = String(user._id);
  const userEmail = String(user.email).toLowerCase();

  return group.members.find(
    (m) => (m.user && String(m.user) === userId) || m.email === userEmail
  );
}

async function loadAuthorizedGroup(groupId, user) {
  const group = await Group.findById(groupId);
  if (!group) {
    const err = new Error('Group not found');
    err.statusCode = 404;
    throw err;
  }

  const member = findUserMemberInGroup(group, user);
  const isCreator = String(group.createdBy) === String(user._id);
  if (!member && !isCreator) {
    const err = new Error('You do not have access to this group');
    err.statusCode = 403;
    throw err;
  }

  return { group, currentMember: member, isGroupAdmin: isCreator || member?.role === 'admin' };
}

module.exports = {
  protect,
  findUserMemberInGroup,
  loadAuthorizedGroup
};
