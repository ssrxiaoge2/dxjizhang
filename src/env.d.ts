/// <reference types="vite/client" />

/** Electron 预加载脚本暴露的 API 类型 */
interface ElectronAPI {
  // 花销
  getAllExpenses: () => Promise<Expense[]>
  addExpense: (expense: {
    amount: number; categoryL1: string; categoryL2: string
    note: string; date: string
  }) => Promise<Expense>
  deleteExpense: (id: string) => Promise<boolean>
  searchExpenses: (params: {
    keyword?: string; categoryL1?: string
    dateFrom?: string; dateTo?: string
  }) => Promise<Expense[]>
  getMonthlyStats: (year: number, month: number) => Promise<MonthlyStats>

  // 预算
  getBudget: (month: string) => Promise<Budget | null>
  setBudget: (month: string, amount: number) => Promise<Budget>

  // 导出
  exportCsv: () => Promise<{ success: boolean; canceled?: boolean; count?: number; error?: string }>
}

/** 预算记录 */
interface Budget {
  month: string
  amount: number
  updated_at: string
}

/** 花销记录 */
interface Expense {
  id: string
  amount: number
  category_l1: string
  category_l2: string
  note: string
  date: string
  created_at: string
}

/** 月度统计 */
interface MonthlyStats {
  year: number
  month: number
  totalAmount: number
  categoryBreakdown: Array<{
    category_l1: string
    total: number
    count: number
  }>
  recordCount: number
}

/** 一级分类 */
interface L1Category {
  name: string
  icon: string
  l2Categories: string[]
}

/** 分类配置 */
interface CategoryConfig {
  l1Categories: L1Category[]
}

interface Window {
  electronAPI: ElectronAPI
}
