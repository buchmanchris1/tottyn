import type { Pool, PoolClient } from "pg";

export const emailPattern = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i;
const poolEmails = `CASE WHEN jsonb_typeof(details->'correspondentEmails')='array'
  THEN details->'correspondentEmails' ELSE jsonb_build_array(details->>'correspondentEmail') END`;
export const normalizedEmails = `ARRAY(
  SELECT lower(btrim(value #>> '{}')) AS email
  FROM jsonb_array_elements(${poolEmails}) WITH ORDINALITY AS addresses(value, position)
  WHERE jsonb_typeof(value)='string' AND btrim(value #>> '{}') ~* $1
  GROUP BY 1 ORDER BY min(position)
)`;

type Lead = { serial_number: string; details: Record<string, string> };

export function leadFields(lead: Lead, email: string): Record<string, string> {
  return {
    serialNo: lead.serial_number,
    serialNumber: lead.serial_number,
    correspondentName: lead.details.correspondentName ?? "",
    correspondentEmail: email,
    correspondentPhone: lead.details.correspondentPhone ?? "",
    correspondentAddress: lead.details.correspondentAddress ?? "",
  };
}

// A reset or re-import during SMTP must not consume the replacement record.
const leadVersion = "md5(jsonb_build_array(serial_number, extract(epoch from added_at), details)::text)";

export async function nextMailLead(db: Pool | PoolClient) {
  const { rows: [lead] } = await db.query<Lead & { version: string; recipient: string }>(
    `SELECT serial_number, details, ${leadVersion} AS version, contact.recipient
     FROM tottyn_scraper.leads
     CROSS JOIN LATERAL (SELECT (${normalizedEmails})[1] AS recipient) contact
     WHERE contact.recipient IS NOT NULL
     ORDER BY added_at, serial_number LIMIT 1`,
    [emailPattern.source.replace("(?:", "(")],
  );
  return lead ? {
    version: lead.version,
    recipient: lead.recipient,
    fields: leadFields(lead, lead.recipient),
  } : null;
}

export async function removeLeadRecipient(
  client: PoolClient, serial: string, recipient: string, version: string | null = null,
) {
  const locked = await client.query(
    `SELECT serial_number FROM tottyn_scraper.leads
     WHERE serial_number=$1 AND ($2::text IS NULL OR ${leadVersion}=$2) FOR UPDATE`,
    [serial, version],
  );
  if (!locked.rowCount) return false;
  await client.query(`WITH remaining AS (
    SELECT COALESCE(jsonb_agg(e.email ORDER BY e.position), '[]'::jsonb) AS emails
    FROM tottyn_scraper.leads l CROSS JOIN LATERAL jsonb_array_elements_text(
      CASE WHEN jsonb_typeof(l.details->'correspondentEmails')='array' THEN l.details->'correspondentEmails'
        ELSE jsonb_build_array(l.details->>'correspondentEmail') END
    ) WITH ORDINALITY AS e(email, position)
    WHERE l.serial_number=$1 AND btrim(e.email)<>'' AND lower(btrim(e.email))<>lower($2)
  )
  UPDATE tottyn_scraper.leads l
  SET details=(l.details-'correspondentEmail') || jsonb_build_object('correspondentEmails', remaining.emails)
    || CASE WHEN remaining.emails->0 IS NULL THEN '{}'::jsonb
            ELSE jsonb_build_object('correspondentEmail', remaining.emails->0) END
  FROM remaining WHERE l.serial_number=$1`,[serial,recipient]);
  await client.query(`DELETE FROM tottyn_scraper.leads WHERE serial_number=$1 AND NOT EXISTS (
    SELECT 1 FROM jsonb_array_elements_text(CASE WHEN jsonb_typeof(details->'correspondentEmails')='array' THEN details->'correspondentEmails'
      WHEN NULLIF(details->>'correspondentEmail','') IS NOT NULL THEN jsonb_build_array(details->>'correspondentEmail') ELSE '[]'::jsonb END) e
    WHERE btrim(e)<>'' )`,[serial]);
  return true;
}
