const express = require('express');
const {
  getSettlements,
  createSettlement,
  updateSettlement,
  deleteSettlement
} = require('../controllers/settlementController');
const { protect } = require('../middleware/auth');

const router = express.Router();

router.use(protect);

router.route('/').get(getSettlements).post(createSettlement);
router.route('/:id').put(updateSettlement).delete(deleteSettlement);

module.exports = router;
