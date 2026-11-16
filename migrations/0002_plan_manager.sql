-- Plan manager details, asked for only when the plan is plan-managed.
-- Andrew sources the rest from the name, so one free text box is enough and
-- it is optional: a referrer who does not know is never blocked.
ALTER TABLE referrals ADD COLUMN plan_manager TEXT
  CHECK (plan_manager IS NULL OR length(plan_manager) <= 300);
