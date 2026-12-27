// Shapes of the shared task board, for the server and the screen.
export const STATUSES = { open: 'פתוחה', in_progress: 'בטיפול', done: 'בוצעה' } as const
export const APPROVALS = { none: '', pending: 'ממתינה לאישור בני', approved: 'אושרה', rejected: 'נדחתה' } as const
export type TaskStatus = keyof typeof STATUSES
export type Approval = keyof typeof APPROVALS

export type Member = { id: string; name: string }
export type TaskNote = { created_at: string; author: string; via_ai: boolean; body: string }
export type Task = {
  id: string; created_at: string; updated_at: string; title: string; details: string
  status: TaskStatus; due_date: string | null; assignee_id: string | null; assignee: string
  created_by_name: string; approval: Approval; notes: TaskNote[]
}
export type AiKey = { id: string; owner: string; created_at: string; last_used_at: string | null }
