import type { NextFunction, Request, Response } from "express";
import { fromNodeHeaders } from "better-auth/node";
import { auth } from "../config/auth.js";

export interface AuthenticatedUser {
  id: string;
  role?: string;
  email?: string;
  name?: string;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthenticatedUser;
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const session = await auth.api.getSession({
      headers: fromNodeHeaders(req.headers),
    });

    const user = session?.user as AuthenticatedUser | undefined;
    if (!user?.id) {
      res.status(401).json({ success: false, message: "Authentication required." });
      return;
    }

    req.user = user;
    next();
  } catch {
    res.status(401).json({ success: false, message: "Authentication required." });
  }
}

export function requireRole(role: string, message?: string) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user?.id) {
      res.status(401).json({ success: false, message: "Authentication required." });
      return;
    }

    if (req.user.role !== role) {
      res.status(403).json({
        success: false,
        message: message ?? `${role.charAt(0).toUpperCase() + role.slice(1)} access required.`,
      });
      return;
    }

    next();
  };
}
