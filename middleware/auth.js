import { createRemoteJWKSet, jwtVerify } from "jose";
import { ObjectId } from "mongodb";
import { db } from "../lib/db.js";

const clientUrl = process.env.CLIENT_URL;
const JWKS = createRemoteJWKSet(new URL(`${clientUrl}/api/auth/jwks`));

export async function verifyToken(req, res, next) {
  const [type, token] = (req.headers.authorization || "").split(" ");
  if (type !== "Bearer" || !token) {
    return res.status(401).json({ success: false, message: "Unauthorized" });
  }

  try {
    const { payload } = await jwtVerify(token, JWKS, {
      issuer: clientUrl,
      audience: clientUrl,
    });

    // role database থেকে নেওয়া হচ্ছে, যাতে পরিবর্তন সাথে সাথে কার্যকর হয়
    const user = await db.collection("user").findOne({ _id: new ObjectId(payload.sub) });
    if (!user || user.status === "inactive") {
      return res.status(403).json({ success: false, message: "Account not available" });
    }

    req.user = { id: payload.sub, email: user.email, role: user.role };
    next();
  } catch (error) {
    console.error(error.message);
    res.status(401).json({ success: false, message: "Invalid or expired token" });
  }
}

export const verifyRole = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user?.role)) {
    return res.status(403).json({ success: false, message: "Forbidden" });
  }
  next();
};