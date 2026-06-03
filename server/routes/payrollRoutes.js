const express = require('express');
const router = express.Router();
const payrollController = require('../controllers/payrollController');
const { authenticate } = require('../middleware/auth');

router.use(authenticate);

router.get('/summary', payrollController.getSummary);
router.get('/all-salaries', payrollController.getAllSalaries);
router.get('/salary-breakdown', payrollController.getSalaryBreakdown);
router.get('/download-paysheet', payrollController.downloadPaysheet);
router.get('/settings', payrollController.getSettings);
router.get('/commission-status', payrollController.getCommissionStatus);
router.get('/recalculate-all', payrollController.recalculateAll);
router.put('/settings/:id', payrollController.updateSettings);
router.post('/process-monthly', payrollController.processMonthly);
router.post('/mark-paid', payrollController.markAsPaid);
router.post('/pay-salary', payrollController.paySalary);
router.get('/advances', payrollController.getAdvances);
router.post('/advance/request', payrollController.requestAdvance);
router.put('/advance/:id/status', payrollController.approveAdvance);

// Templates
router.get('/templates', payrollController.getTemplates);
router.post('/templates', payrollController.createTemplate);
router.put('/templates/:id', payrollController.updateTemplate);
router.delete('/templates/:id', payrollController.deleteTemplate);
router.post('/templates/apply', payrollController.applyTemplate);

module.exports = router;
