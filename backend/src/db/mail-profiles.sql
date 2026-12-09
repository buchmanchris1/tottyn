BEGIN;
CREATE TABLE IF NOT EXISTS tottyn_mail.profile_options (
  id uuid PRIMARY KEY,
  kind text NOT NULL CHECK (kind IN ('templates','sender-names','subjects')),
  name text NOT NULL,
  content jsonb NOT NULL DEFAULT '{}'
);
CREATE TABLE IF NOT EXISTS tottyn_mail.profiles (
  id uuid PRIMARY KEY,
  name text NOT NULL,
  template uuid REFERENCES tottyn_mail.profile_options(id) ON DELETE SET NULL,
  sender_name uuid REFERENCES tottyn_mail.profile_options(id) ON DELETE SET NULL,
  subject uuid REFERENCES tottyn_mail.profile_options(id) ON DELETE SET NULL
);
DO $mail_profiles$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns
      WHERE table_schema='tottyn_mail' AND table_name='profiles' AND column_name='owner_id') THEN
    ALTER TABLE tottyn_mail.profiles DROP COLUMN owner_id;
    ALTER TABLE tottyn_mail.profile_options DROP COLUMN owner_id;
    ALTER TABLE tottyn_mail.profile_options ADD PRIMARY KEY (id);
    ALTER TABLE tottyn_mail.profiles ADD PRIMARY KEY (id),
      ADD FOREIGN KEY (template) REFERENCES tottyn_mail.profile_options(id) ON DELETE SET NULL,
      ADD FOREIGN KEY (sender_name) REFERENCES tottyn_mail.profile_options(id) ON DELETE SET NULL,
      ADD FOREIGN KEY (subject) REFERENCES tottyn_mail.profile_options(id) ON DELETE SET NULL;
  END IF;
END;
$mail_profiles$;
COMMIT;
