import { NextFunction, Request, Response } from "express";
import { ZodType } from "zod";
import { AppError } from "../error/error";

interface ValidationSchemas {
  body?: ZodType;
  params?: ZodType;
  query?: ZodType;
}

function isZodSchema(value: ZodType | ValidationSchemas): value is ZodType {
  return typeof (value as ZodType | undefined)?.safeParse === "function";
}

// validate(Schema)                 → validates req.body only (back-compat)
// validate({ body?, params?, query? }) → validates each part separately
export function validate(input: ZodType | ValidationSchemas) {
  const schemas: ValidationSchemas = isZodSchema(input)
    ? { body: input }
    : input;

  return (req: Request, res: Response, next: NextFunction) => {
    try {
      const issues: { path: string; message: string }[] = [];

      const parse = (part: "body" | "params" | "query") => {
        const schema = schemas[part];
        if (!schema) return;
        const result = schema.safeParse(req[part]);
        if (result.success) {
          // write parsed values back (zod defaults / coercion)
          if (part === "body") req.body = result.data;
          else if (part === "params")
            req.params = result.data as typeof req.params;
          // Express 5 defines `query` as a getter-only accessor on the
          // request — plain assignment throws "which has only a getter".
          // Redefine it as a plain value property instead.
          else
            Object.defineProperty(req, "query", {
              value: result.data,
              writable: true,
              configurable: true,
              enumerable: true,
            });
          return;
        }
        for (const issue of result.error.issues) {
          issues.push({ path: issue.path.join("."), message: issue.message });
        }
      };

      parse("body");
      parse("params");
      parse("query");

      if (issues.length > 0) {
        throw new AppError("Validation failed", 422, true, issues);
      }
      next();
    } catch (error) {
      next(error);
    }
  };
}
