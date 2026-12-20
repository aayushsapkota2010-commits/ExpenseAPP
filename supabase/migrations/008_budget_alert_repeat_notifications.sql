alter table public.budget_notification_log
  drop constraint if exists budget_notification_log_budget_id_user_id_period_start_notification_type_key;

drop index if exists public.budget_notification_log_alert_event_key;

create unique index if not exists budget_notification_log_alert_event_key
  on public.budget_notification_log (
    household_id,
    budget_id,
    user_id,
    period_start,
    notification_type,
    spent_amount
  );
