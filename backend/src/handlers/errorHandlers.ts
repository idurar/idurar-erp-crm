/*
  Catch Errors Handler

  With async/await, you need some way to catch errors
  Instead of using try{} catch(e) {} in each controller, we wrap the function in
  catchErrors(), catch any errors they throw, and pass it along to our express middleware with next()
*/

import type { Request, Response, NextFunction } from 'express';

module.exports.catchErrors = (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown> | unknown) => {
  return function (req: Request, res: Response, next: NextFunction) {
    return Promise.resolve(fn(req, res, next)).catch((error: unknown) => {
      const err = error as { name?: string; message?: string };
      if (err?.name === 'ValidationError') {
        return res.status(400).json({
          success: false,
          result: null,
          message: 'Required fields are not supplied',
          controller: fn.name,
          error: err,
        });
      } else {
        // Server Error
        return res.status(500).json({
          success: false,
          result: null,
          message: err?.message ?? 'Internal server error',
          controller: fn.name,
          error: err,
        });
      }
    });
  };
};

/*
  Not Found Error Handler

  If we hit a route that is not found, we mark it as 404 and pass it along to the next error handler to display
*/
module.exports.notFound = (req: Request, res: Response, _next: NextFunction) => {
  return res.status(404).json({
    success: false,
    message: "Api url doesn't exist ",
  });
};

/*
  Development Error Handler

  In development we show good error messages so if we hit a syntax error or any other previously un-handled error, we can show good info on what happened
*/
module.exports.developmentErrors = (error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  const err = error as { message?: string; status?: number; stack?: string };
  const stack = err?.stack || '';
  const errorDetails = {
    message: err?.message,
    status: err?.status,
    stackHighlighted: stack.replace(/[a-z_-\d]+.js:\d+:\d+/gi, '<mark>$&</mark>'),
  };
  void errorDetails;

  return res.status(500).json({
    success: false,
    message: err?.message ?? 'Internal server error',
    error: err,
  });
};

/*
  Production Error Handler

  No stacktraces are leaked to admin
*/
module.exports.productionErrors = (error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  const err = error as { message?: string };
  return res.status(500).json({
    success: false,
    message: err?.message ?? 'Internal server error',
    error: err,
  });
};

export {};
