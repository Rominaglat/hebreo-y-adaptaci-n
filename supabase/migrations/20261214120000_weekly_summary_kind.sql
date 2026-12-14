-- The weekly email now also goes to students without a weekly goal. Their sends
-- are claimed in lifecycle_email_sends (one per student per week), because
-- weekly_goal_snapshots needs a goal and feeds the goal widget's history.
ALTER TABLE public.lifecycle_email_sends DROP CONSTRAINT IF EXISTS lifecycle_email_sends_kind_check;
ALTER TABLE public.lifecycle_email_sends ADD CONSTRAINT lifecycle_email_sends_kind_check
  CHECK (kind IN ('welcome_6h','tips_48h','inactive_7d','weekly_summary'));
