import { contextBridge, ipcRenderer } from 'electron'

/**
 * 预加载脚本：在渲染进程和主进程之间建立安全的通信桥梁
 * 通过 contextBridge 暴露有限的 API 给前端，保证安全性
 */
contextBridge.exposeInMainWorld('electronAPI', {
  // 花销
  getAllExpenses: () => ipcRenderer.invoke('expense:getAll'),
  addExpense: (expense: {
    amount: number; categoryL1: string; categoryL2: string
    note: string; date: string
  }) => ipcRenderer.invoke('expense:add', expense),
  deleteExpense: (id: string) => ipcRenderer.invoke('expense:delete', id),
  searchExpenses: (params: {
    keyword?: string; categoryL1?: string
    dateFrom?: string; dateTo?: string
  }) => ipcRenderer.invoke('expense:search', params),
  getMonthlyStats: (year: number, month: number) =>
    ipcRenderer.invoke('expense:getMonthlyStats', year, month),

  // 预算
  getBudget: (month: string) => ipcRenderer.invoke('budget:get', month),
  setBudget: (month: string, amount: number) =>
    ipcRenderer.invoke('budget:set', month, amount),

  // 导出
  exportCsv: () => ipcRenderer.invoke('export:csv')
})
