import jwt from "jsonwebtoken";
import User from "../models/User.js";
import { getJwtSecret } from "../utils/generateToken.js";

/**
 * Middleware to protect routes via JWT authentication and verified-account enforcement
 */
export const protect = async (req, res, next) => {
  let token;

  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith("Bearer")
  ) {
    try {
      token = req.headers.authorization.split(" ")[1];

      const secret = getJwtSecret();
      const decoded = jwt.verify(token, secret);

      const user = await User.findById(decoded.id).select("-password");

      if (!user) {
        return res.status(401).json({
          success: false,
          message: "User not found or token invalid",
        });
      }

      if (user.isActive === false) {
        return res.status(403).json({
          success: false,
          message: "Account is inactive. Please contact an administrator.",
        });
      }

      if (user.isVerified !== true) {
        return res.status(403).json({
          success: false,
          message: "Email verification required. Please verify your email address to access this resource.",
        });
      }

      req.user = user;
      return next();
    } catch (error) {
      console.error("Auth middleware error:", error.message);
      return res.status(401).json({
        success: false,
        message: "Not authorized, token failed",
      });
    }
  }

  return res.status(401).json({
    success: false,
    message: "Not authorized, no token provided",
  });
};

/**
 * Role-based authorization middleware
 * @param  {...string} roles Allowed roles ('admin', 'faculty', etc.)
 */
export const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Not authorized",
      });
    }

    const userRole = req.user.role;
    const normalizedAllowedRoles = roles.flatMap((r) =>
      r === "admin" || r === "administrator" ? ["admin", "administrator"] : [r]
    );

    if (!normalizedAllowedRoles.includes(userRole)) {
      return res.status(403).json({
        success: false,
        message: `Role (${userRole || "guest"}) is not authorized to perform this operation`,
      });
    }
    return next();
  };
};
