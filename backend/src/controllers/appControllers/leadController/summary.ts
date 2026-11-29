import type { Request, Response } from 'express';

module.exports = async (Model: any, req: Request, res: Response) => {
  const [total, newLeads, active, reached, interested, notInterested] = await Promise.all([
    Model.countDocuments({ removed: false }),
    Model.countDocuments({ removed: false, status: 'new' }),
    Model.countDocuments({ removed: false, status: { $ne: 'not interested' } }),
    Model.countDocuments({ removed: false, status: 'reached' }),
    Model.countDocuments({ removed: false, status: 'interested' }),
    Model.countDocuments({ removed: false, status: 'not interested' }),
  ]);

  return res.status(200).json({
    success: true,
    result: { total, newLeads, active, reached, interested, notInterested },
    message: 'Successfully get summary of leads',
  });
};

export {};
