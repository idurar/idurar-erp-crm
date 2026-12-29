import type { Request, Response } from 'express';

const protectedFields = new Set([
  '_id',
  '__v',
  'removed',
  'created',
  'updated',
  'createdBy',
]);

const create = async (Model: any, req: Request, res: Response) => {
  const body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return res.status(400).json({
      success: false,
      result: null,
      message: 'Invalid create document',
    });
  }

  // Strip server-owned fields so clients cannot spoof them.
  const sanitized: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(body)) {
    if (!protectedFields.has(key)) {
      sanitized[key] = value;
    }
  }

  const now = new Date();
  const doc = {
    ...sanitized,
    removed: false,
    createdBy: (req as any).admin?._id,
    created: now,
    updated: now,
  };

  // Creating a new document in the collection
  const result = await new Model(doc).save();

  // Returning successfull response
  return res.status(200).json({
    success: true,
    result,
    message: 'Successfully Created the document in Model ',
  });
};

module.exports = create;

export {};
