import { app, BrowserWindow, ipcMain, dialog } from 'electron'
import { join } from 'path'
import * as fs from 'fs'
import { initDatabase, getDatabase } from './database'

let mainWindow: BrowserWindow | null = null

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    title: '丁香记账',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false
    }
  })

  if (process.env.ELECTRON_RENDERER_URL) {
    mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }

  mainWindow.on('closed', () => { mainWindow = null })
}

function registerIpcHandlers() {
  const db = getDatabase()

  // ====== 花销 ======

  ipcMain.handle('expense:getAll', async () => db.getAllExpenses())

  ipcMain.handle('expense:add', async (_event, expense) => db.addExpense(expense))

  ipcMain.handle('expense:delete', async (_event, id: string) => db.deleteExpense(id))

  ipcMain.handle('expense:search', async (_event, params) => db.searchExpenses(params))

  ipcMain.handle('expense:getMonthlyStats', async (_event, year: number, month: number) =>
    db.getMonthlyStats(year, month)
  )

  // ====== 预算 ======

  ipcMain.handle('budget:get', async (_event, month: string) => db.getBudget(month))

  ipcMain.handle('budget:set', async (_event, month: string, amount: number) =>
    db.setBudget(month, amount)
  )

  // ====== 自定义分类 ======

  ipcMain.handle('category:getCustom', async () => db.getCustomCategories())

  ipcMain.handle('category:add', async (_event, params: {
    name: string; icon: string; type: string; parentL1: string | null
  }) => db.addCustomCategory(params))

  ipcMain.handle('category:update', async (_event, id: string, params: {
    name: string; icon: string
  }) => db.updateCustomCategory(id, params))

  ipcMain.handle('category:delete', async (_event, id: string) => db.deleteCustomCategory(id))

  // ====== CSV 导出 ======

  ipcMain.handle('export:csv', async () => {
    if (!mainWindow) return { success: false, error: '窗口未打开' }

    const result = await dialog.showSaveDialog(mainWindow, {
      title: '导出花销数据',
      defaultPath: `丁香记账_导出_${new Date().toISOString().slice(0, 10)}.csv`,
      filters: [
        { name: 'CSV 文件', extensions: ['csv'] },
        { name: '所有文件', extensions: ['*'] }
      ]
    })

    if (result.canceled || !result.filePath) {
      return { success: false, canceled: true }
    }

    try {
      const data = db.exportAllExpenses()

      // 生成 CSV（带 BOM 头，Excel 友好）
      const BOM = '﻿'
      const headers = ['日期', '一级分类', '二级分类', '金额', '备注', '记录时间']
      const rows = data.map(r => [
        r.date,
        r.category_l1,
        r.category_l2,
        r.amount.toFixed(2),
        `"${(r.note || '').replace(/"/g, '""')}"`,
        r.created_at
      ])

      const csv = BOM + [headers.join(','), ...rows.map(r => r.join(','))].join('\n')
      fs.writeFileSync(result.filePath, csv, 'utf-8')

      return { success: true, count: data.length }
    } catch (err: any) {
      return { success: false, error: err.message }
    }
  })
}

app.whenReady().then(async () => {
  await initDatabase()
  registerIpcHandlers()
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow()
    }
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
