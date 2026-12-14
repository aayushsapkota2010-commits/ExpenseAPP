import { z } from 'zod'

export const expenseSchema = z.object({
  category_id: z.string().min(1, 'Category is required'),
  amount: z.number().positive('Amount must be positive'),
  currency_code: z.string().min(1, 'Currency is required'),
  description: z.string().optional(),
  expense_date: z.string().min(1, 'Date is required'),
  tags: z.array(z.string()).optional(),
})

export const categorySchema = z.object({
  name: z.string().min(1, 'Category name is required'),
  icon: z.string().optional(),
  color: z.string().optional(),
})

export const budgetSchema = z.object({
  category_id: z.string().min(1, 'Category is required'),
  amount: z.number().positive('Amount must be positive'),
  period_start: z.string().min(1, 'Start date is required'),
  period_end: z.string().min(1, 'End date is required'),
})

export const recurringRuleSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  amount: z.number().positive('Amount must be positive'),
  currency_code: z.string().min(1, 'Currency is required'),
  category_id: z.string().optional(),
  frequency: z.string().min(1, 'Frequency is required'),
  start_date: z.string().min(1, 'Start date is required'),
  end_date: z.string().optional(),
  tags: z.array(z.string()).optional(),
})