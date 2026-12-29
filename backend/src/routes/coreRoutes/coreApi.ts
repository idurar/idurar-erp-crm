const express = require('express');

const { catchErrors } = require('@/handlers/errorHandlers');

const router = express.Router();

const adminController = require('@/controllers/coreControllers/adminController');
const settingController = require('@/controllers/coreControllers/settingController');
const dashboardController = require('@/controllers/coreControllers/dashboardController');

const { img402Upload } = require('@/middlewares/uploadMiddleware');

// //_______________________________ Admin management_______________________________

router.route('/admin/read/:id').get(catchErrors(adminController.read));

router.route('/admin/password-update/:id').patch(catchErrors(adminController.updatePassword));

//_______________________________ Admin Profile _______________________________

router.route('/admin/profile/password').patch(catchErrors(adminController.updateProfilePassword));
router
  .route('/admin/profile/update')
  .patch(
    img402Upload({ fileType: 'image', fieldName: 'photo' }),
    catchErrors(adminController.updateProfile)
  );

// //____________________________________________ API for Global Setting _________________

router.route('/setting/create').post(catchErrors(settingController.create));
router.route('/setting/read/:id').get(catchErrors(settingController.read));
router.route('/setting/update/:id').patch(catchErrors(settingController.update));
//router.route('/setting/delete/:id).delete(catchErrors(settingController.delete));
router.route('/setting/search').get(catchErrors(settingController.search));
router.route('/setting/list').get(catchErrors(settingController.list));
router.route('/setting/listAll').get(catchErrors(settingController.listAll));
router.route('/setting/filter').get(catchErrors(settingController.filter));
router
  .route('/setting/readBySettingKey/:settingKey')
  .get(catchErrors(settingController.readBySettingKey));
router.route('/setting/listBySettingKey').get(catchErrors(settingController.listBySettingKey));
router.route('/setting/updateBySettingKey').patch(catchErrors(settingController.updateBySettingKey));
router.route('/setting/updateBySettingKey/:settingKey').patch(catchErrors(settingController.updateBySettingKey));
router.route('/setting/upload').patch(
  img402Upload({ fileType: 'image', fieldName: 'settingValue' }),
  catchErrors(settingController.updateBySettingKey)
);
router
  .route('/setting/upload/:settingKey')
  .patch(
    img402Upload({ fileType: 'image', fieldName: 'settingValue' }),
    catchErrors(settingController.updateBySettingKey)
  );
router.route('/setting/updateManySetting').patch(catchErrors(settingController.updateManySetting));

// Dashboard Analytics
router.route('/dashboard/overview').get(catchErrors(dashboardController.getOverview));
router.route('/dashboard/revenue-chart').get(catchErrors(dashboardController.getRevenueChart));
router.route('/dashboard/top-products').get(catchErrors(dashboardController.getTopProducts));
router.route('/dashboard/low-stock').get(catchErrors(dashboardController.getLowStockAlerts));
router.route('/dashboard/inventory-valuation').get(catchErrors(dashboardController.getInventoryValuation));
router.route('/dashboard/payment-breakdown').get(catchErrors(dashboardController.getPaymentBreakdown));
router.route('/dashboard/top-customers').get(catchErrors(dashboardController.getTopCustomers));

module.exports = router;

export {};
