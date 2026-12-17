import { deliveryHold, serverSnapshot } from "../services/server-mail.ts";
import { Router } from "express";
import { postgres } from "../services/connections.ts";
import { session } from "./auth.ts";

export const serverBmailerRouter = Router();
serverBmailerRouter.use(async (req, res, next) => {
  res.set("Cache-Control", "no-store");
  const active = await session(req);
  if (!active) return res.status(401).json({error:{message:"Please log in."}});
  if (!["Admin","Tester"].includes(active.role))
    return res.status(403).json({error:{message:"Administrator or tester access is required."}});
  next();
});

serverBmailerRouter.get("/", async (_req, res) => {
  res.json(await serverSnapshot(postgres));
});
serverBmailerRouter.use((_req,res)=>res.status(409).json({error:{message:deliveryHold}}));
