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

const deliveryHold = "Server delivery is not connected.";
serverBmailerRouter.get("/", async (_req, res) => {
  const {rows:[quota]} = await postgres.query(`
    SELECT coalesce(sum(s.daily_limit),0)::int AS "limit",
      coalesce(sum(u.sent),0)::int AS sent,
      coalesce(sum(greatest(s.daily_limit-coalesce(u.sent,0),0)),0)::int AS remaining
    FROM tottyn_mail.server_apis a CROSS JOIN tottyn_mail.server_settings s
    LEFT JOIN tottyn_mail.server_daily_usage u ON u.server_id=a.id AND u.usage_day=current_date
    WHERE a.status='passed'`);
  res.json({quota,deliveryHold,run:null,review:[],pool:{leads:0,recipients:0}});
});
serverBmailerRouter.use((_req,res)=>res.status(409).json({error:{message:deliveryHold}}));
