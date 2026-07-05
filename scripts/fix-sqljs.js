/**
 * 修复 sql.js 在 Rollup 打包后的兼容问题：
 *
 * 1. 将 `module = void 0;` 替换为 `var _em_module = void 0;`
 *    避免 Emscripten 代码破坏 Rollup IIFE 的 module 闭包变量。
 *
 * 2. 复制 sql-wasm.wasm 到输出目录
 *    sql.js 在运行时需要加载 WASM 文件，默认从 JS 文件所在目录查找。
 */
const fs = require('fs');
const path = require('path');

const mainOutDir = path.join(__dirname, '..', 'out', 'main');
const mainFile = path.join(mainOutDir, 'index.js');

if (!fs.existsSync(mainFile)) {
  console.log('[fix-sqljs] Main process output not found, skipping.');
  process.exit(0);
}

// 1. 修复 module 变量冲突
let code = fs.readFileSync(mainFile, 'utf-8');

if (code.includes('module = void 0;')) {
  code = code.replace(/\bmodule\s*=\s*void\s+0\s*;?/g, 'var _em_module = void 0;');
  fs.writeFileSync(mainFile, code, 'utf-8');
  console.log('[fix-sqljs] Fixed sql.js module conflict.');
}

// 2. 复制 WASM 文件
const wasmSrc = path.join(__dirname, '..', 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm');
const wasmDest = path.join(mainOutDir, 'sql-wasm.wasm');

if (fs.existsSync(wasmSrc)) {
  fs.copyFileSync(wasmSrc, wasmDest);
  console.log('[fix-sqljs] Copied sql-wasm.wasm to output directory.');
} else {
  console.log('[fix-sqljs] WARNING: sql-wasm.wasm not found at:', wasmSrc);
}
