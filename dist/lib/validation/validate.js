"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.validate = validate;
const error_1 = require("../error/error");
function isZodSchema(value) {
    return typeof value?.safeParse === "function";
}
// validate(Schema)                 → validates req.body only (back-compat)
// validate({ body?, params?, query? }) → validates each part separately
function validate(input) {
    const schemas = isZodSchema(input)
        ? { body: input }
        : input;
    return (req, res, next) => {
        try {
            const issues = [];
            const parse = (part) => {
                const schema = schemas[part];
                if (!schema)
                    return;
                const result = schema.safeParse(req[part]);
                if (result.success) {
                    // write parsed values back (zod defaults / coercion)
                    if (part === "body")
                        req.body = result.data;
                    else if (part === "params")
                        req.params = result.data;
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
                throw new error_1.AppError("Validation failed", 422, true, issues);
            }
            next();
        }
        catch (error) {
            next(error);
        }
    };
}
