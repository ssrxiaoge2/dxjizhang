import { app } from 'electron'
import { join } from 'path'
import * as fs from 'fs'
import { v4 as uuidv4 } from 'uuid'
import initSqlJs, { Database as SqlJsDatabase } from 'sql.js'

let db: SqlJsDatabase | null = null
let dbPath: string

/** 初始化数据库连接并创建表结构 */
export async function initDatabase(): Promise<void> {
  const userDataPath = app.getPath('userData')
  dbPath = join(userDataPath, 'clove-accounting.db')

  // sql.js 需要加载 WASM 文件。开发时在 JS 同目录，打包后在 extraResources
  const SQL = await initSqlJs({
    locateFile: (file: string) => {
      // 1. 开发模式：JS 文件同目录
      const devPath = join(__dirname, file)
      if (fs.existsSync(devPath)) return devPath

      // 2. 打包模式：extraResources 目录
      const prodPath = join(process.resourcesPath || '', file)
      if (fs.existsSync(prodPath)) return prodPath

      // 3. 兜底：直接用 __dirname（某些 sql.js 版本会自动处理）
      return devPath
    }
  })

  if (fs.existsSync(dbPath)) {
    const buffer = fs.readFileSync(dbPath)
    db = new SQL.Database(buffer)
  } else {
    db = new SQL.Database()
  }

  // 花销表
  db.run(`
    CREATE TABLE IF NOT EXISTS expenses (
      id TEXT PRIMARY KEY,
      amount REAL NOT NULL,
      category_l1 TEXT NOT NULL,
      category_l2 TEXT NOT NULL,
      note TEXT DEFAULT '',
      date TEXT NOT NULL,
      created_at TEXT NOT NULL
    )
  `)

  db.run(`CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses(date)`)

  // 自定义分类表（用户新增的分类）
  db.run(`
    CREATE TABLE IF NOT EXISTS custom_categories (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      icon TEXT DEFAULT '📦',
      type TEXT NOT NULL,
      parent_l1 TEXT,
      created_at TEXT NOT NULL
    )
  `)

  // 预算表（每月一条，月份格式 YYYY-MM）
  db.run(`
    CREATE TABLE IF NOT EXISTS budgets (
      month TEXT PRIMARY KEY,
      amount REAL NOT NULL,
      updated_at TEXT NOT NULL
    )
  `)

  saveToDisk()
}

function saveToDisk(): void {
  if (db) {
    const data = db.export()
    fs.writeFileSync(dbPath, Buffer.from(data))
  }
}

/** 将查询结果转为对象数组 */
function rowsToObjects(results: { columns: string[]; values: any[][] }[]): Record<string, unknown>[] {
  if (results.length === 0) return []
  const { columns, values } = results[0]
  return values.map((row: any[]) => {
    const obj: Record<string, unknown> = {}
    columns.forEach((col: string, i: number) => { obj[col] = row[i] })
    return obj
  })
}

export function getDatabase() {
  if (!db) throw new Error('数据库未初始化，请先调用 initDatabase()')

  return {
    // ====== 花销 CRUD ======

    getAllExpenses() {
      return rowsToObjects(db!.exec(
        'SELECT * FROM expenses ORDER BY date DESC, created_at DESC'
      ))
    },

    addExpense(expense: {
      amount: number; categoryL1: string; categoryL2: string
      note: string; date: string
    }) {
      const id = `exp_${uuidv4().replace(/-/g, '').slice(0, 12)}`
      const createdAt = new Date().toISOString()
      db!.run(
        `INSERT INTO expenses (id, amount, category_l1, category_l2, note, date, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [id, expense.amount, expense.categoryL1, expense.categoryL2,
         expense.note, expense.date, createdAt]
      )
      saveToDisk()
      return { id, ...expense, createdAt }
    },

    deleteExpense(id: string) {
      db!.run('DELETE FROM expenses WHERE id = ?', [id])
      const changes = db!.getRowsModified()
      saveToDisk()
      return changes > 0
    },

    /** 搜索过滤花销 */
    searchExpenses(params: {
      keyword?: string
      categoryL1?: string
      dateFrom?: string
      dateTo?: string
    }) {
      let sql = 'SELECT * FROM expenses WHERE 1=1'
      const sqlParams: (string | number)[] = []

      if (params.keyword) {
        sql += ' AND (note LIKE ? OR category_l2 LIKE ?)'
        sqlParams.push(`%${params.keyword}%`, `%${params.keyword}%`)
      }
      if (params.categoryL1) {
        sql += ' AND category_l1 = ?'
        sqlParams.push(params.categoryL1)
      }
      if (params.dateFrom) {
        sql += ' AND date >= ?'
        sqlParams.push(params.dateFrom)
      }
      if (params.dateTo) {
        sql += ' AND date <= ?'
        sqlParams.push(params.dateTo)
      }

      sql += ' ORDER BY date DESC, created_at DESC'
      return rowsToObjects(db!.exec(sql, sqlParams))
    },

    /** 导出所有数据（用于 CSV） */
    exportAllExpenses() {
      return rowsToObjects(db!.exec(
        'SELECT date, category_l1, category_l2, amount, note, created_at FROM expenses ORDER BY date DESC, created_at DESC'
      )) as Array<{
        date: string; category_l1: string; category_l2: string
        amount: number; note: string; created_at: string
      }>
    },

    getMonthlyStats(year: number, month: number) {
      const monthStr = `${year}-${String(month).padStart(2, '0')}`
      const results = db!.exec(
        `SELECT category_l1, SUM(amount) as total, COUNT(*) as count
         FROM expenses WHERE date LIKE ? GROUP BY category_l1 ORDER BY total DESC`,
        [`${monthStr}%`]
      )

      if (results.length === 0 || results[0].values.length === 0) {
        return { year, month, totalAmount: 0, categoryBreakdown: [], recordCount: 0 }
      }

      const rows = rowsToObjects(results) as Array<{
        category_l1: string; total: number; count: number
      }>

      return {
        year, month,
        totalAmount: rows.reduce((s, r) => s + r.total, 0),
        categoryBreakdown: rows,
        recordCount: rows.reduce((s, r) => s + r.count, 0)
      }
    },

    // ====== 自定义分类 CRUD ======

    getCustomCategories() {
      return rowsToObjects(db!.exec(
        'SELECT * FROM custom_categories ORDER BY created_at ASC'
      )) as Array<{
        id: string; name: string; icon: string; type: string
        parent_l1: string | null; created_at: string
      }>
    },

    addCustomCategory(params: {
      name: string; icon: string; type: string; parentL1: string | null
    }) {
      const id = `cat_${uuidv4().replace(/-/g, '').slice(0, 12)}`
      const createdAt = new Date().toISOString()
      db!.run(
        `INSERT INTO custom_categories (id, name, icon, type, parent_l1, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [id, params.name, params.icon, params.type, params.parentL1, createdAt]
      )
      saveToDisk()
      return { id, ...params, createdAt }
    },

    updateCustomCategory(id: string, params: { name: string; icon: string }) {
      db!.run(
        'UPDATE custom_categories SET name = ?, icon = ? WHERE id = ?',
        [params.name, params.icon, id]
      )
      const changes = db!.getRowsModified()
      saveToDisk()
      return changes > 0
    },

    deleteCustomCategory(id: string) {
      // 先查出这个分类的信息
      const results = db!.exec('SELECT * FROM custom_categories WHERE id = ?', [id])
      if (results.length === 0 || results[0].values.length === 0) return false

      const cat = rowsToObjects(results)[0] as {
        id: string; name: string; type: string; parent_l1: string | null
      }

      if (cat.type === 'l1') {
        // 删除该 L1 下的所有 L2 子分类
        db!.run('DELETE FROM custom_categories WHERE parent_l1 = ?', [cat.name])
      }

      db!.run('DELETE FROM custom_categories WHERE id = ?', [id])
      saveToDisk()
      return true
    },

    // ====== 预算 CRUD ======

    getBudget(month: string) {
      const results = db!.exec('SELECT * FROM budgets WHERE month = ?', [month])
      if (results.length === 0 || results[0].values.length === 0) return null
      return rowsToObjects(results)[0] as { month: string; amount: number; updated_at: string }
    },

    setBudget(month: string, amount: number) {
      const now = new Date().toISOString()
      db!.run(
        `INSERT OR REPLACE INTO budgets (month, amount, updated_at) VALUES (?, ?, ?)`,
        [month, amount, now]
      )
      saveToDisk()
      return { month, amount, updated_at: now }
    },

    deleteBudget(month: string) {
      db!.run('DELETE FROM budgets WHERE month = ?', [month])
      saveToDisk()
      return true
    }
  }
}
