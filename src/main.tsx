import React from 'react'
import ReactDOM from 'react-dom/client'
import { ConfigProvider } from 'antd'
import zhCN from 'antd/locale/zh_CN'
import App from './App'
import './App.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ConfigProvider
      locale={zhCN}
      theme={{
        token: {
          colorPrimary: '#4f6f52',     // 丁香绿 — 主色调
          borderRadius: 8,
          fontSize: 14
        }
      }}
    >
      <App />
    </ConfigProvider>
  </React.StrictMode>
)
