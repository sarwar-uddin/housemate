export const NOTIFICATION_TYPES = {
  payment_to_confirm: "Payments waiting for you to confirm",
  payment_decided: "When your payment is confirmed or rejected",
  needs_split: "Bills that need splitting (admins)",
  month_review: "When a month is being closed",
  month_finalized: "When a month is closed, with your balance",
  deposit_due: "Reminder: your deposit is due",
  missing_meals: "Reminder: meals not logged",
  bill_due: "Reminder: a bill is due",
  item_assigned: "Shopping assigned to you",
} as const;

export type NotificationType = keyof typeof NOTIFICATION_TYPES;
