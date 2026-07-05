import { useState, useEffect, useMemo, useCallback } from 'react'
import {
  Layout, Button, Modal, Form, Input, Select, DatePicker, message, Menu,
  InputNumber, Space, Tag, Tooltip
} from 'antd'
import {
  DeleteOutlined, UnorderedListOutlined, PieChartOutlined,
  EditOutlined, SearchOutlined, DownloadOutlined,
  SettingOutlined, ClearOutlined, LockOutlined, PlusOutlined
} from '@ant-design/icons'
import dayjs, { Dayjs } from 'dayjs'
import 'dayjs/locale/zh-cn'
import isSameOrAfter from 'dayjs/plugin/isSameOrAfter'
import isSameOrBefore from 'dayjs/plugin/isSameOrBefore'
import ReactECharts from 'echarts-for-react'
import categoryData from '../data/categories.json'

dayjs.locale('zh-cn')
dayjs.extend(isSameOrAfter)
dayjs.extend(isSameOrBefore)

const { TextArea } = Input
const categoryConfig: CategoryConfig = categoryData

const CHART_COLORS = [
  '#4f6f52', '#6d9b6e', '#8db88f', '#a8d0aa',
  '#c5e0c7', '#3d7a40', '#7db87f', '#5a8f5e',
  '#9ec9a0', '#b8d8ba'
]

// 分类图标候选列表
const EMOJI_OPTIONS = [
  '🍜', '🚗', '🛒', '🏠', '🎮', '💊', '📚', '🎁', '💰', '📦',
  '☕', '🍰', '💻', '📱', '👕', '💄', '🏃', '🐱', '🎵', '✈️',
  '🏥', '🎓', '💼', '🔧', '🌱', '💝', '🌟', '🔥', '⚽', '🎯',
  '🛍️', '🚌', '🏦', '📝', '🎨', '🍺', '👶', '💐', '🏠', '📊'
]

const menuItems = [
  { key: 'bill', icon: <UnorderedListOutlined />, label: '账单' },
  { key: 'stats', icon: <PieChartOutlined />, label: '统计' },
  { key: 'settings', icon: <SettingOutlined />, label: '设置' }
]

function App() {
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [selectedL1, setSelectedL1] = useState<string | null>(null)
  const [currentView, setCurrentView] = useState('bill')
  const [currentMonth, setCurrentMonth] = useState(dayjs())
  const [form] = Form.useForm()

  // 搜索状态
  const [searchKeyword, setSearchKeyword] = useState('')
  const [filterCategory, setFilterCategory] = useState<string | null>(null)
  const [isSearching, setIsSearching] = useState(false)

  // 预算状态
  const [budget, setBudget] = useState<Budget | null>(null)
  const [isBudgetModalOpen, setIsBudgetModalOpen] = useState(false)
  const [budgetForm] = Form.useForm()

  // 自定义分类状态
  const [customCategories, setCustomCategories] = useState<CustomCategory[]>([])
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false)
  const [editingCategory, setEditingCategory] = useState<{
    id?: string; type: 'l1' | 'l2'; parentL1?: string
  } | null>(null)
  const [categoryForm] = Form.useForm()
  const [selectedEmoji, setSelectedEmoji] = useState('📦')
  const [expandedL1, setExpandedL1] = useState<string | null>(null)

  useEffect(() => { loadExpenses(); loadBudget(); loadCustomCategories() }, [])

  // ====== 数据加载 ======

  const loadExpenses = async () => {
    try {
      const data = await window.electronAPI.getAllExpenses()
      setExpenses(data)
    } catch { setExpenses([]) }
  }

  const loadBudget = async () => {
    try {
      const monthStr = currentMonth.format('YYYY-MM')
      const b = await window.electronAPI.getBudget(monthStr)
      setBudget(b)
    } catch { setBudget(null) }
  }

  const loadCustomCategories = async () => {
    try {
      const data = await window.electronAPI.getCustomCategories()
      setCustomCategories(data)
    } catch { setCustomCategories([]) }
  }

  // 合并内置分类和自定义分类（供全 APP 使用）
  const mergedCategories = useMemo((): MergedL1[] => {
    const result: MergedL1[] = []

    // 1. 内置 L1 分类
    for (const builtin of categoryConfig.l1Categories) {
      const l2s: MergedL2[] = builtin.l2Categories.map(name => ({
        name, isBuiltin: true, customId: null
      }))
      // 追加属于该 L1 的自定义 L2
      for (const cc of customCategories) {
        if (cc.type === 'l2' && cc.parent_l1 === builtin.name) {
          l2s.push({ name: cc.name, isBuiltin: false, customId: cc.id })
        }
      }
      result.push({
        name: builtin.name, icon: builtin.icon,
        l2Categories: l2s, isBuiltin: true, customId: null
      })
    }

    // 2. 自定义 L1 分类
    for (const cc of customCategories) {
      if (cc.type === 'l1') {
        const l2s: MergedL2[] = []
        for (const cc2 of customCategories) {
          if (cc2.type === 'l2' && cc2.parent_l1 === cc.name) {
            l2s.push({ name: cc2.name, isBuiltin: false, customId: cc2.id })
          }
        }
        result.push({
          name: cc.name, icon: cc.icon,
          l2Categories: l2s, isBuiltin: false, customId: cc.id
        })
      }
    }

    return result
  }, [customCategories])

  const doSearch = useCallback(async () => {
    if (!searchKeyword && !filterCategory) {
      setIsSearching(false)
      await loadExpenses()
      return
    }
    try {
      setIsSearching(true)
      const data = await window.electronAPI.searchExpenses({
        keyword: searchKeyword || undefined,
        categoryL1: filterCategory || undefined
      })
      setExpenses(data)
    } catch { /* fallback */ }
  }, [searchKeyword, filterCategory])

  // 切换月份时重新加载预算
  useEffect(() => { loadBudget() }, [currentMonth])

  // ====== 数据处理 ======

  const monthExpenses = useMemo(() => {
    const monthStr = currentMonth.format('YYYY-MM')
    return expenses.filter(e => e.date.startsWith(monthStr))
  }, [expenses, currentMonth])

  const monthTotal = useMemo(() => {
    return monthExpenses.reduce((sum, e) => sum + e.amount, 0)
  }, [monthExpenses])

  // 预算进度
  const budgetProgress = useMemo(() => {
    if (!budget || budget.amount <= 0) return null
    const pct = Math.min((monthTotal / budget.amount) * 100, 100)
    const isOver = monthTotal > budget.amount
    const remaining = budget.amount - monthTotal
    return { pct, isOver, remaining, budgetAmount: budget.amount }
  }, [monthTotal, budget])

  const monthCategoryStats = useMemo(() => {
    const map: Record<string, { icon: string; total: number; count: number }> = {}
    monthExpenses.forEach(e => {
      if (!map[e.category_l1]) {
        const cat = mergedCategories.find(c => c.name === e.category_l1)
        map[e.category_l1] = { icon: cat?.icon || '📦', total: 0, count: 0 }
      }
      map[e.category_l1].total += e.amount
      map[e.category_l1].count += 1
    })
    return Object.entries(map)
      .map(([name, data]) => ({ name, ...data }))
      .sort((a, b) => b.total - a.total)
  }, [monthExpenses])

  const dailyStats = useMemo(() => {
    const daysInMonth = currentMonth.daysInMonth()
    const daily: Record<number, number> = {}
    for (let d = 1; d <= daysInMonth; d++) daily[d] = 0
    monthExpenses.forEach(e => {
      const day = parseInt(e.date.split('-')[2], 10)
      daily[day] = (daily[day] || 0) + e.amount
    })
    return Object.entries(daily).map(([day, amount]) => ({
      day: parseInt(day), amount: Math.round(amount * 100) / 100
    }))
  }, [monthExpenses, currentMonth])

  // 显示的花销（搜索时显示全部，非搜索时显示当月）
  const displayExpenses = useMemo(() => {
    if (isSearching) return expenses
    return monthExpenses
  }, [expenses, monthExpenses, isSearching])

  const groupedExpenses = useMemo(() => {
    const groups: Record<string, Expense[]> = {}
    displayExpenses.forEach(exp => {
      if (!groups[exp.date]) groups[exp.date] = []
      groups[exp.date].push(exp)
    })
    return groups
  }, [displayExpenses])

  // ====== ECharts 配置 ======

  const pieChartOption = useMemo(() => {
    if (monthCategoryStats.length === 0) return null
    return {
      tooltip: {
        trigger: 'item' as const,
        formatter: (params: any) =>
          `${params.name}<br/>¥${params.value.toFixed(2)} (${params.percent}%)`
      },
      legend: { orient: 'vertical' as const, right: 0, top: 'center', textStyle: { fontSize: 12 } },
      color: CHART_COLORS,
      series: [{
        name: '支出分类', type: 'pie', radius: ['50%', '75%'], center: ['40%', '50%'],
        avoidLabelOverlap: false,
        itemStyle: { borderRadius: 6, borderColor: '#fff', borderWidth: 2 },
        label: { show: true, formatter: '{b}\n{d}%', fontSize: 11 },
        emphasis: { label: { fontSize: 16, fontWeight: 'bold' } },
        data: monthCategoryStats.map((s, i) => ({
          value: Math.round(s.total * 100) / 100, name: s.name,
          itemStyle: { color: CHART_COLORS[i % CHART_COLORS.length] }
        }))
      }]
    }
  }, [monthCategoryStats])

  const barChartOption = useMemo(() => {
    if (dailyStats.every(d => d.amount === 0)) return null
    return {
      tooltip: {
        trigger: 'axis' as const,
        formatter: (params: any) => {
          const p = params[0]
          return p.value === 0 ? `${p.name}<br/>无支出` : `${p.name}<br/>支出：¥${p.value.toFixed(2)}`
        }
      },
      grid: { left: 8, right: 16, top: 8, bottom: 24 },
      xAxis: {
        type: 'category' as const,
        data: dailyStats.map(d => `${d.day}日`),
        axisLabel: { fontSize: 10, interval: Math.max(0, Math.floor(dailyStats.length / 15) - 1) },
        axisTick: { alignWithLabel: true }
      },
      yAxis: { type: 'value' as const, show: false },
      series: [{
        data: dailyStats.map(d => d.amount), type: 'bar',
        itemStyle: { color: '#4f6f52', borderRadius: [4, 4, 0, 0] },
        emphasis: { itemStyle: { color: '#3d7a40' } }, barMaxWidth: 20
      }]
    }
  }, [dailyStats])

  const miniPieOption = useMemo(() => {
    if (monthCategoryStats.length === 0) return null
    return {
      tooltip: { trigger: 'item' as const, formatter: (params: any) => `${params.name}: ${params.percent}%` },
      color: CHART_COLORS,
      series: [{
        type: 'pie', radius: ['55%', '80%'], center: ['50%', '50%'],
        avoidLabelOverlap: false, label: { show: false },
        data: monthCategoryStats.map((s, i) => ({
          value: Math.round(s.total * 100) / 100, name: s.name,
          itemStyle: { color: CHART_COLORS[i % CHART_COLORS.length] }
        }))
      }]
    }
  }, [monthCategoryStats])

  // ====== 事件处理 ======

  const handleL1Change = (value: string) => {
    setSelectedL1(value)
    form.setFieldsValue({ categoryL2: undefined })
  }

  const getL2Options = () => {
    if (!selectedL1) return []
    const l1 = mergedCategories.find(c => c.name === selectedL1)
    return l1 ? l1.l2Categories.map(m => ({ label: m.name, value: m.name })) : []
  }

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields()
      await window.electronAPI.addExpense({
        amount: Number(values.amount),
        categoryL1: values.categoryL1,
        categoryL2: values.categoryL2,
        note: values.note || '',
        date: (values.date as Dayjs).format('YYYY-MM-DD')
      })
      message.success('记录成功！')
      setIsModalOpen(false)
      form.resetFields()
      setSelectedL1(null)
      if (isSearching) doSearch()
      else loadExpenses()
    } catch (error: any) {
      if (error?.errorFields) return
      message.error('保存失败，请重试')
    }
  }

  const handleDelete = async (id: string) => {
    try {
      await window.electronAPI.deleteExpense(id)
      message.success('已删除')
      if (isSearching) doSearch()
      else loadExpenses()
    } catch { message.error('删除失败') }
  }

  const handleBudgetSet = async () => {
    try {
      const values = await budgetForm.validateFields()
      const monthStr = currentMonth.format('YYYY-MM')
      const result = await window.electronAPI.setBudget(monthStr, Number(values.amount))
      setBudget(result)
      message.success('预算已设置！')
      setIsBudgetModalOpen(false)
    } catch (error: any) {
      if (error?.errorFields) return
      message.error('设置失败')
    }
  }

  const handleExport = async () => {
    const result = await window.electronAPI.exportCsv()
    if (result.canceled) return
    if (result.success) {
      message.success(`成功导出 ${result.count} 条记录！`)
    } else {
      message.error(result.error || '导出失败')
    }
  }

  const handleClearSearch = () => {
    setSearchKeyword('')
    setFilterCategory(null)
    setIsSearching(false)
    loadExpenses()
  }

  // ====== 分类管理事件处理 ======

  const openAddL1Modal = () => {
    setEditingCategory({ type: 'l1' })
    setSelectedEmoji('📦')
    categoryForm.resetFields()
    setIsCategoryModalOpen(true)
  }

  const openAddL2Modal = (parentL1: string) => {
    setEditingCategory({ type: 'l2', parentL1 })
    setSelectedEmoji('📦')
    categoryForm.resetFields()
    setIsCategoryModalOpen(true)
  }

  const openEditCategoryModal = (cat: {
    id: string; type: 'l1' | 'l2'; name: string; icon: string; parentL1?: string
  }) => {
    setEditingCategory({ id: cat.id, type: cat.type, parentL1: cat.parentL1 })
    setSelectedEmoji(cat.icon)
    categoryForm.setFieldsValue({ name: cat.name })
    setIsCategoryModalOpen(true)
  }

  const handleCategorySave = async () => {
    try {
      const values = await categoryForm.validateFields()
      if (editingCategory?.id) {
        await window.electronAPI.updateCustomCategory(editingCategory.id, {
          name: values.name, icon: selectedEmoji
        })
        message.success('分类已更新！')
      } else {
        await window.electronAPI.addCustomCategory({
          name: values.name,
          icon: selectedEmoji,
          type: editingCategory!.type,
          parentL1: editingCategory!.parentL1 || null
        })
        message.success('分类已添加！')
      }
      setIsCategoryModalOpen(false)
      setEditingCategory(null)
      loadCustomCategories()
    } catch (error: any) {
      if (error?.errorFields) return
      message.error('操作失败')
    }
  }

  const handleCategoryDelete = async (id: string, name: string) => {
    Modal.confirm({
      title: '确认删除',
      content: `确定要删除分类「${name}」吗？\n\n已有花销记录中的分类名称不会改变，但该分类将不再出现在选择列表中。`,
      okText: '确认删除',
      cancelText: '取消',
      okButtonProps: { danger: true },
      onOk: async () => {
        await window.electronAPI.deleteCustomCategory(id)
        message.success('分类已删除')
        loadCustomCategories()
      }
    })
  }

  const getCategoryIcon = (l1Name: string) => {
    const cat = mergedCategories.find(c => c.name === l1Name)
    return cat?.icon || '📦'
  }

  // ====== 渲染：账单视图 ======
  const renderBillView = () => (
    <div className="app-content">
      {/* 搜索栏 */}
      <div style={{
        background: '#fff', borderRadius: 8, padding: '12px 16px',
        marginBottom: 16, display: 'flex', gap: 12, alignItems: 'center',
        boxShadow: '0 1px 2px rgba(0,0,0,0.06)'
      }}>
        <Input
          placeholder="搜索备注或分类..."
          prefix={<SearchOutlined style={{ color: '#bbb' }} />}
          value={searchKeyword}
          onChange={e => setSearchKeyword(e.target.value)}
          onPressEnter={doSearch}
          style={{ width: 220 }}
          allowClear
        />
        <Select
          placeholder="按大类筛选"
          value={filterCategory}
          onChange={v => setFilterCategory(v)}
          allowClear
          style={{ width: 150 }}
          options={mergedCategories.map(c => ({
            label: `${c.icon} ${c.name}`, value: c.name
          }))}
        />
        <Button type="primary" onClick={doSearch} icon={<SearchOutlined />}
          style={{ background: '#4f6f52', borderColor: '#4f6f52' }}>
          搜索
        </Button>
        {isSearching && (
          <Button onClick={handleClearSearch} icon={<ClearOutlined />}>清除</Button>
        )}
        <div style={{ flex: 1 }} />
        <Button onClick={handleExport} icon={<DownloadOutlined />}>导出 CSV</Button>
      </div>

      {/* 花销列表 */}
      {Object.keys(groupedExpenses).length === 0 ? (
        <div style={{ textAlign: 'center', paddingTop: 100, color: '#bbb' }}>
          <div style={{ fontSize: 48, marginBottom: 16 }}>{isSearching ? '🔍' : '📝'}</div>
          <div style={{ fontSize: 16 }}>
            {isSearching ? '没有找到匹配的记录' : '本月还没有记录'}
          </div>
          <div style={{ fontSize: 14, marginTop: 8 }}>
            {isSearching ? '试试其他关键词' : '点击左侧「记一笔」按钮开始记账吧'}
          </div>
        </div>
      ) : (
        <>
          {isSearching && (
            <div style={{ fontSize: 13, color: '#999', marginBottom: 12 }}>
              找到 {displayExpenses.length} 条记录
            </div>
          )}
          {Object.entries(groupedExpenses)
            .sort(([a], [b]) => b.localeCompare(a))
            .map(([date, items]) => (
              <div key={date}>
                <div className="date-group-title">
                  {dayjs(date).format('M月D日 dddd')}
                  <span style={{ fontSize: 12, marginLeft: 8, color: '#bbb' }}>
                    共 {items.length} 笔 · ¥{items.reduce((s, e) => s + e.amount, 0).toFixed(2)}
                  </span>
                </div>
                {items.map(exp => (
                  <div key={exp.id} className="expense-item">
                    <div className="expense-left">
                      <div className="expense-icon">{getCategoryIcon(exp.category_l1)}</div>
                      <div className="expense-info">
                        <div className="expense-category">
                          {exp.category_l1} · {exp.category_l2}
                        </div>
                        {exp.note && <div className="expense-note">{exp.note}</div>}
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <span className="expense-amount">-¥{exp.amount.toFixed(2)}</span>
                      <Button type="text" size="small" danger icon={<DeleteOutlined />}
                        onClick={() => handleDelete(exp.id)} />
                    </div>
                  </div>
                ))}
              </div>
            ))}
        </>
      )}
    </div>
  )

  // ====== 渲染：统计视图 ======
  const renderStatsView = () => (
    <div className="app-content">
      <div style={{ maxWidth: 750, margin: '0 auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
          <h3 style={{ margin: 0, color: '#333' }}>
            {currentMonth.format('YYYY年M月')} 支出统计
          </h3>
          <Button icon={<SettingOutlined />} onClick={() => {
            budgetForm.setFieldsValue({ amount: budget?.amount || '' })
            setIsBudgetModalOpen(true)
          }}>
            预算设置
          </Button>
        </div>

        {/* 预算进度 */}
        {budgetProgress && (
          <div style={{
            background: '#fff', borderRadius: 12, padding: '16px 24px',
            boxShadow: '0 1px 4px rgba(0,0,0,0.06)', marginBottom: 16
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8, fontSize: 14 }}>
              <span style={{ color: '#666' }}>
                预算 ¥{budgetProgress.budgetAmount.toFixed(0)}
              </span>
              <span style={{ color: budgetProgress.isOver ? '#e74c3c' : '#4f6f52', fontWeight: 600 }}>
                {budgetProgress.isOver
                  ? `超支 ¥${Math.abs(budgetProgress.remaining).toFixed(2)}`
                  : `剩余 ¥${budgetProgress.remaining.toFixed(2)}`}
              </span>
            </div>
            <div style={{ height: 10, borderRadius: 5, background: '#f0f0f0', overflow: 'hidden' }}>
              <div style={{
                height: '100%', borderRadius: 5,
                background: budgetProgress.isOver
                  ? 'linear-gradient(90deg, #e74c3c, #f39c12)'
                  : 'linear-gradient(90deg, #4f6f52, #7db87f)',
                width: `${budgetProgress.pct}%`,
                transition: 'width 0.3s'
              }} />
            </div>
            <div style={{ fontSize: 12, color: '#999', marginTop: 4, textAlign: 'right' }}>
              已用 {budgetProgress.pct.toFixed(1)}%
            </div>
          </div>
        )}

        {/* 总支出卡片 */}
        <div style={{
          background: 'linear-gradient(135deg, #4f6f52, #6b9b6e)',
          borderRadius: 12, padding: '24px 32px', marginBottom: 16,
          color: '#fff', display: 'flex', justifyContent: 'space-between', alignItems: 'center'
        }}>
          <div>
            <div style={{ fontSize: 14, opacity: 0.85 }}>总支出</div>
            <div style={{ fontSize: 32, fontWeight: 700, marginTop: 4 }}>
              ¥{monthTotal.toFixed(2)}
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: 13, opacity: 0.75 }}>{monthExpenses.length} 笔记录</div>
            <div style={{ fontSize: 13, opacity: 0.75, marginTop: 4 }}>
              日均 ¥{(monthTotal / Math.max(dayjs().date(), 1)).toFixed(2)}
            </div>
          </div>
        </div>

        {/* 图表区 */}
        {monthCategoryStats.length > 0 ? (
          <>
            <div style={{
              background: '#fff', borderRadius: 12, padding: '20px 24px',
              boxShadow: '0 1px 4px rgba(0,0,0,0.06)', marginBottom: 16
            }}>
              <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 4, color: '#333' }}>
                分类占比
              </div>
              {pieChartOption && (
                <ReactECharts option={pieChartOption} style={{ height: 320 }} opts={{ renderer: 'svg' }} />
              )}
            </div>

            <div style={{
              background: '#fff', borderRadius: 12, padding: '20px 24px',
              boxShadow: '0 1px 4px rgba(0,0,0,0.06)', marginBottom: 16
            }}>
              <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 4, color: '#333' }}>
                每日支出趋势
              </div>
              {barChartOption ? (
                <ReactECharts option={barChartOption} style={{ height: 240 }} opts={{ renderer: 'svg' }} />
              ) : (
                <div style={{ textAlign: 'center', padding: '40px 0', color: '#ccc' }}>暂无数据</div>
              )}
            </div>

            <div style={{
              background: '#fff', borderRadius: 12, padding: '16px 24px',
              boxShadow: '0 1px 4px rgba(0,0,0,0.06)', marginBottom: 16
            }}>
              <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 16, color: '#333' }}>分类排行</div>
              {monthCategoryStats.map((stat, idx) => {
                const pct = monthTotal > 0 ? (stat.total / monthTotal * 100) : 0
                return (
                  <div key={stat.name} style={{
                    display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0',
                    borderBottom: idx < monthCategoryStats.length - 1 ? '1px solid #f5f5f5' : 'none'
                  }}>
                    <span style={{ fontSize: 20 }}>{stat.icon}</span>
                    <div style={{ flex: 1 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                        <span style={{ fontSize: 14, fontWeight: 500 }}>{stat.name}</span>
                        <span style={{ fontSize: 14, color: '#e74c3c', fontWeight: 500 }}>
                          ¥{stat.total.toFixed(2)}
                        </span>
                      </div>
                      <div style={{ height: 6, borderRadius: 3, background: '#f0f0f0', overflow: 'hidden' }}>
                        <div style={{
                          height: '100%', borderRadius: 3,
                          background: `linear-gradient(90deg, ${CHART_COLORS[idx % CHART_COLORS.length]}, ${CHART_COLORS[(idx + 5) % CHART_COLORS.length]})`,
                          width: `${Math.max(pct, 3)}%`, transition: 'width 0.3s'
                        }} />
                      </div>
                      <div style={{ fontSize: 12, color: '#999', marginTop: 2 }}>
                        {stat.count} 笔 · {pct.toFixed(1)}%
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          </>
        ) : (
          <div style={{ textAlign: 'center', paddingTop: 80, color: '#ccc' }}>
            <div style={{ fontSize: 48 }}>📊</div>
            <div style={{ fontSize: 14, marginTop: 8 }}>本月暂无数据</div>
          </div>
        )}

        {/* 月份切换 */}
        <div style={{ textAlign: 'center', marginTop: 8, display: 'flex', gap: 12, justifyContent: 'center' }}>
          <Button onClick={() => setCurrentMonth(currentMonth.subtract(1, 'month'))}>上个月</Button>
          <Button onClick={() => setCurrentMonth(dayjs())}
            disabled={currentMonth.isSame(dayjs(), 'month')}>回到本月</Button>
          <Button onClick={() => setCurrentMonth(currentMonth.add(1, 'month'))}
            disabled={currentMonth.isSameOrAfter(dayjs(), 'month')}>下个月</Button>
        </div>
      </div>
    </div>
  )

  // ====== 渲染：设置视图（分类管理） ======
  const renderSettingsView = () => (
    <div className="app-content">
      <div style={{ maxWidth: 700, margin: '0 auto' }}>
        <div style={{
          display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24
        }}>
          <h3 style={{ margin: 0, color: '#333' }}>分类管理</h3>
          <Button type="primary" onClick={openAddL1Modal}
            style={{ background: '#4f6f52', borderColor: '#4f6f52' }}>
            添加大类
          </Button>
        </div>

        <div style={{ color: '#999', fontSize: 13, marginBottom: 16 }}>
          🔒 标记表示预设分类，不可修改或删除。你可以添加新的分类，或在任意大类下添加小类。
        </div>

        {mergedCategories.map(l1 => (
          <div key={l1.name} style={{
            background: '#fff', borderRadius: 12,
            boxShadow: '0 1px 4px rgba(0,0,0,0.06)', marginBottom: 12,
            overflow: 'hidden'
          }}>
            {/* L1 大类行 */}
            <div style={{
              display: 'flex', alignItems: 'center', padding: '14px 20px',
              cursor: 'pointer',
              background: expandedL1 === l1.name ? '#f9faf9' : '#fff',
              borderBottom: expandedL1 === l1.name ? '1px solid #f0f0f0' : 'none'
            }} onClick={() => setExpandedL1(expandedL1 === l1.name ? null : l1.name)}>
              <span style={{ fontSize: 22, marginRight: 12 }}>{l1.icon}</span>
              <span style={{ flex: 1, fontSize: 15, fontWeight: 500, color: '#333' }}>
                {l1.name}
              </span>
              {l1.isBuiltin ? (
                <Tooltip title="预设分类，不可修改">
                  <Tag icon={<LockOutlined />} style={{
                    border: 'none', background: '#f5f5f5', color: '#999',
                    fontSize: 12, padding: '2px 8px', borderRadius: 4
                  }}>预设</Tag>
                </Tooltip>
              ) : (
                <Space size={4} onClick={e => e.stopPropagation()}>
                  <Button type="text" size="small"
                    icon={<EditOutlined style={{ fontSize: 13, color: '#999' }} />}
                    onClick={() => openEditCategoryModal({
                      id: l1.customId!, type: 'l1',
                      name: l1.name, icon: l1.icon
                    })} />
                  <Button type="text" size="small"
                    icon={<DeleteOutlined style={{ fontSize: 13, color: '#e74c3c' }} />}
                    onClick={() => handleCategoryDelete(l1.customId!, l1.name)} />
                </Space>
              )}
              <span style={{
                marginLeft: 12, fontSize: 18, color: '#bbb',
                transform: expandedL1 === l1.name ? 'rotate(90deg)' : 'rotate(0deg)',
                transition: 'transform 0.2s'
              }}>›</span>
            </div>

            {/* L2 小类列表 */}
            {expandedL1 === l1.name && (
              <div style={{ padding: '8px 20px 16px' }}>
                {l1.l2Categories.length === 0 ? (
                  <div style={{ color: '#ccc', fontSize: 13, padding: '8px 0', textAlign: 'center' }}>
                    暂无小类
                  </div>
                ) : (
                  l1.l2Categories.map(l2 => (
                    <div key={l2.name} style={{
                      display: 'flex', alignItems: 'center',
                      padding: '8px 0 8px 34px', fontSize: 14
                    }}>
                      <span style={{ flex: 1, color: '#555' }}>{l2.name}</span>
                      {l2.isBuiltin ? (
                        <Tag style={{
                          border: 'none', background: '#f5f5f5', color: '#bbb',
                          fontSize: 11, padding: '0 6px', borderRadius: 3
                        }}>预设</Tag>
                      ) : (
                        <Space size={4}>
                          <Button type="text" size="small"
                            icon={<EditOutlined style={{ fontSize: 12, color: '#999' }} />}
                            onClick={() => openEditCategoryModal({
                              id: l2.customId!, type: 'l2',
                              name: l2.name, icon: '', parentL1: l1.name
                            })} />
                          <Button type="text" size="small"
                            icon={<DeleteOutlined style={{ fontSize: 12, color: '#e74c3c' }} />}
                            onClick={() => handleCategoryDelete(l2.customId!, l2.name)} />
                        </Space>
                      )}
                    </div>
                  ))
                )}
                <div style={{ padding: '4px 0 4px 34px' }}>
                  <Button type="dashed" size="small"
                    icon={<PlusOutlined />}
                    onClick={() => openAddL2Modal(l1.name)}
                    style={{ color: '#4f6f52', borderColor: '#c5d5c7' }}>
                    添加小类
                  </Button>
                </div>
              </div>
            )}
          </div>
        ))}

        {mergedCategories.length === 0 && (
          <div style={{ textAlign: 'center', paddingTop: 80, color: '#ccc' }}>
            <div style={{ fontSize: 48 }}>📂</div>
            <div style={{ fontSize: 14, marginTop: 8 }}>暂无分类数据</div>
          </div>
        )}
      </div>
    </div>
  )

  return (
    <div className="app-layout">
      {/* 顶部导航 */}
      <div className="app-header">
        <div className="logo">
          <span className="logo-icon">🌿</span>
          <span>丁香记账</span>
        </div>
      </div>

      <div className="app-body">
        {/* 左侧导航 */}
        <div className="app-sider">
          <Menu mode="inline" selectedKeys={[currentView]}
            onClick={({ key }) => { setCurrentView(key); handleClearSearch() }}
            items={menuItems} style={{ border: 'none' }} />
          <div style={{ padding: '12px 24px', borderTop: '1px solid #f0f0f0', marginTop: 8 }}>
            <Button type="primary" icon={<EditOutlined />} block
              onClick={() => setIsModalOpen(true)}
              style={{ background: '#4f6f52', borderColor: '#4f6f52', borderRadius: 8, height: 40 }}>
              记一笔
            </Button>
          </div>
        </div>

        {/* 主内容区 */}
        {currentView === 'bill' ? renderBillView() :
         currentView === 'stats' ? renderStatsView() :
         renderSettingsView()}

        {/* 右侧统计面板（设置页隐藏） */}
        {currentView !== 'settings' && (
        <div className="app-stat-panel">
          <div className="stat-total">
            <div className="stat-total-label">{currentMonth.format('M月')} 支出</div>
            <div className="stat-total-amount">
              ¥{monthTotal.toFixed(2)}
              <span className="stat-total-unit"> 元</span>
            </div>
            <div style={{ fontSize: 13, color: '#999', marginTop: 4 }}>
              {monthExpenses.length} 笔记录
            </div>
          </div>

          {/* 预算指示 */}
          {budget && (
            <div style={{
              background: '#fafafa', borderRadius: 8, padding: 12,
              marginBottom: 16, textAlign: 'center'
            }}>
              <div style={{ fontSize: 12, color: '#999' }}>月度预算 ¥{budget.amount}</div>
              <div style={{
                margin: '8px 0', height: 6, borderRadius: 3,
                background: '#e8e8e8', overflow: 'hidden'
              }}>
                <div style={{
                  height: '100%', borderRadius: 3,
                  background: monthTotal > budget.amount ? '#e74c3c' : '#4f6f52',
                  width: `${Math.min((monthTotal / Math.max(budget.amount, 1)) * 100, 100)}%`,
                  transition: 'width 0.3s'
                }} />
              </div>
              <div style={{ fontSize: 12, color: monthTotal > budget.amount ? '#e74c3c' : '#4f6f52' }}>
                {monthTotal > budget.amount
                  ? `超支 ¥${(monthTotal - budget.amount).toFixed(0)}`
                  : `剩余 ¥${(budget.amount - monthTotal).toFixed(0)}`}
              </div>
            </div>
          )}

          {miniPieOption && (
            <div style={{ marginBottom: 16 }}>
              <ReactECharts option={miniPieOption} style={{ height: 200 }} opts={{ renderer: 'svg' }} />
            </div>
          )}

          {monthCategoryStats.length > 0 && (
            <div>
              <div style={{ fontSize: 13, fontWeight: 600, color: '#666', marginBottom: 8 }}>分类明细</div>
              {monthCategoryStats.map(stat => {
                const pct = monthTotal > 0 ? (stat.total / monthTotal * 100) : 0
                return (
                  <div key={stat.name} style={{
                    display: 'flex', alignItems: 'center', gap: 8, padding: '6px 0', fontSize: 13
                  }}>
                    <span>{stat.icon}</span>
                    <span style={{ flex: 1, color: '#555' }}>{stat.name}</span>
                    <span style={{ color: '#333', fontWeight: 500, marginRight: 4 }}>{pct.toFixed(0)}%</span>
                    <span style={{ color: '#e74c3c', fontSize: 12 }}>¥{stat.total.toFixed(0)}</span>
                  </div>
                )
              })}
            </div>
          )}
        </div>
        )}
      </div>

      {/* 记一笔弹窗 */}
      <Modal title="记一笔" open={isModalOpen}
        onCancel={() => { setIsModalOpen(false); form.resetFields(); setSelectedL1(null) }}
        onOk={handleSubmit} okText="保存" cancelText="取消" destroyOnClose>
        <Form form={form} layout="vertical" style={{ marginTop: 16 }} initialValues={{ date: dayjs() }}>
          <Form.Item name="amount" label="金额（元）"
            rules={[
              { required: true, message: '请输入金额' },
              {
                validator: (_, value) => {
                  if (value && (isNaN(value) || Number(value) <= 0))
                    return Promise.reject('请输入有效的正数金额')
                  if (value && !/^\d+(\.\d{1,2})?$/.test(value))
                    return Promise.reject('最多保留两位小数')
                  return Promise.resolve()
                }
              }
            ]}>
            <Input placeholder="例如：35.50" prefix="¥" style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="categoryL1" label="一级分类"
            rules={[{ required: true, message: '请选择一级分类' }]}>
            <Select placeholder="请选择" onChange={handleL1Change}
              options={mergedCategories.map(c => ({
                label: `${c.icon} ${c.name}`, value: c.name
              }))} />
          </Form.Item>
          <Form.Item name="categoryL2" label="二级分类"
            rules={[{ required: true, message: '请选择二级分类' }]}>
            <Select placeholder={selectedL1 ? '请选择' : '请先选择一级分类'}
              options={getL2Options()} disabled={!selectedL1} />
          </Form.Item>
          <Form.Item name="date" label="日期">
            <DatePicker style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="note" label="备注">
            <TextArea placeholder="选填，例如：中午点了一份黄焖鸡" rows={2} />
          </Form.Item>
        </Form>
      </Modal>

      {/* 预算设置弹窗 */}
      <Modal title="预算设置" open={isBudgetModalOpen}
        onCancel={() => setIsBudgetModalOpen(false)}
        onOk={handleBudgetSet} okText="保存" cancelText="取消" destroyOnClose>
        <Form form={budgetForm} layout="vertical" style={{ marginTop: 16 }}>
          <div style={{ marginBottom: 16, color: '#666', fontSize: 13 }}>
            为 {currentMonth.format('YYYY年M月')} 设置月度预算
          </div>
          <Form.Item name="amount" label="预算金额（元）"
            rules={[
              { required: true, message: '请输入预算金额' },
              {
                validator: (_, value) => {
                  if (value && (isNaN(value) || Number(value) <= 0))
                    return Promise.reject('请输入有效的正数金额')
                  return Promise.resolve()
                }
              }
            ]}>
            <InputNumber
              prefix="¥"
              placeholder="例如：3000"
              style={{ width: '100%' }}
              min={0}
              precision={2}
            />
          </Form.Item>
          {budget && (
            <div style={{ color: '#999', fontSize: 12 }}>
              当前预算：¥{budget.amount}（设置于 {dayjs(budget.updated_at).format('M月D日 HH:mm')}）
            </div>
          )}
        </Form>
      </Modal>

      {/* 分类编辑弹窗 */}
      <Modal
        title={editingCategory?.id ? '编辑分类' : '添加分类'}
        open={isCategoryModalOpen}
        onCancel={() => { setIsCategoryModalOpen(false); setEditingCategory(null) }}
        onOk={handleCategorySave}
        okText="保存"
        cancelText="取消"
        destroyOnClose
      >
        <Form form={categoryForm} layout="vertical" style={{ marginTop: 16 }}>
          <Form.Item name="name" label="分类名称"
            rules={[
              { required: true, message: '请输入分类名称' },
              { max: 10, message: '分类名称最多10个字' }
            ]}>
            <Input placeholder="例如：日料" maxLength={10} />
          </Form.Item>

          {/* 仅 L1 分类或编辑 L1 时显示图标选择 */}
          {(editingCategory?.type === 'l1' || (editingCategory?.id && editingCategory?.type === 'l1')) && (
            <Form.Item label="选择图标">
              <div style={{
                display: 'grid', gridTemplateColumns: 'repeat(10, 1fr)',
                gap: 6, maxHeight: 160, overflowY: 'auto',
                padding: '8px', background: '#fafafa', borderRadius: 8
              }}>
                {EMOJI_OPTIONS.map(emoji => (
                  <div key={emoji} onClick={() => setSelectedEmoji(emoji)} style={{
                    fontSize: 22, textAlign: 'center', padding: '4px 2px',
                    cursor: 'pointer', borderRadius: 6,
                    background: selectedEmoji === emoji ? '#e6f0e7' : 'transparent',
                    border: selectedEmoji === emoji ? '2px solid #4f6f52' : '2px solid transparent',
                    transition: 'all 0.15s'
                  }}>{emoji}</div>
                ))}
              </div>
              <div style={{ marginTop: 8, fontSize: 13, color: '#999' }}>
                当前选择：<span style={{ fontSize: 18 }}>{selectedEmoji}</span>
              </div>
            </Form.Item>
          )}

          {editingCategory?.type === 'l2' && editingCategory?.parentL1 && (
            <div style={{ color: '#999', fontSize: 13, marginBottom: 8 }}>
              所属大类：{editingCategory.parentL1}
              {!editingCategory?.id && (
                <span style={{ marginLeft: 8, fontSize: 12, color: '#bbb' }}>
                  （小类将添加到此大类下）
                </span>
              )}
            </div>
          )}

          {editingCategory?.type === 'l1' && !editingCategory?.id && (
            <div style={{ color: '#999', fontSize: 13, marginBottom: 8 }}>
              创建大类后，你可以在该大类下添加小类。
            </div>
          )}
        </Form>
      </Modal>
    </div>
  )
}

export default App
