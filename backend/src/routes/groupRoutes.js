const express = require('express');
const {
  getGroups,
  createGroup,
  getGroupById,
  getGroupSummary,
  updateGroup,
  deleteGroup,
  addMember,
  updateMember,
  removeMember
} = require('../controllers/groupController');
const { protect } = require('../middleware/auth');

const router = express.Router();

router.use(protect);

router.route('/').get(getGroups).post(createGroup);
router.route('/:id').get(getGroupById).put(updateGroup).delete(deleteGroup);
router.get('/:id/summary', getGroupSummary);

router.post('/:id/members', addMember);
router.route('/:id/members/:memberId').put(updateMember).delete(removeMember);

module.exports = router;
